/**
 * 鲸语鲸言（WHALE_TALK.EXE）回归：
 * 1. 编解码算法：默认「大 / 肥 / 鱼 / ～」，密文不带标点与显式词表，首尾 3+1 隐式携带词表；
 * 2. 解码自动识别密文自身词表，切换自定义词后旧密文仍能还原原文；
 * 3. 自定义 4 个单字素密语词逐格校验（空 / 多字 / 重复 / 控制字符 / 单 emoji 与 ZWJ emoji）、实时生效与 localStorage 兜底；
 * 4. 仅保存合法密语词，不保存明文 / 密文；离开再进入不重复挂载、样式不重复注入；
 * 5. 复制 / 清空 / 报错状态 / 自定义面板展开收起；
 * 6. 1280 桌面三栏、390 / 320 手机上下布局、844×390 矮横屏、高对比、主题色与减弱动效。
 * 运行：node tests/whale-talk.test.mjs --chrome <path> [--shots <dir>]
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';
import {
  DEFAULT_TOKENS,
  TOKENS_KEY,
  encodeText,
  decodeText,
  validateTokens
} from '../modules/tools/mini-bay/whale-talk.js';

const EXPECTED_NIHAO = '～肥大肥大大大鱼大大～鱼肥～鱼～肥肥大鱼';
const EXPECTED_LONG = '～肥大肥大～～～鱼～肥鱼鱼鱼～鱼～大肥～肥鱼鱼大大肥鱼大～～肥鱼肥鱼大鱼大鱼鱼～鱼肥大大～肥大肥鱼大～～肥鱼～～大肥鱼肥大～大鱼～～鱼肥肥大～肥肥大～肥～肥肥肥鱼鱼肥鱼';
const LONG_PLAIN = '今晚八点见，别迟到。';
const CUSTOM = ['突', '了', '我', '8'];
const EXPECTED_CUSTOM_NIHAO = encodeText('你好', CUSTOM);
const EXPECTED_CUSTOM_WEINISHUI = '8了突了突突突我突突8我我我8我突了我突突了了我我8突我';

const t = await launchTestSite({ name: 'whale-talk' });
let code = 1;
await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

try {
  const { js, sleep, waitFor, check } = t;

  // ---------- 0. 纯算法与校验 ----------
  check('纯算法：默认词表为 大 / 肥 / 鱼 / ～，示例「你好」与长句密文精确匹配且无标点',
    DEFAULT_TOKENS.join('') === '大肥鱼～'
    && encodeText('你好') === EXPECTED_NIHAO
    && EXPECTED_NIHAO.length === 20
    && encodeText(LONG_PLAIN) === EXPECTED_LONG
    && EXPECTED_LONG.length === 84
    && !/[，。！？、；：,.!?;:#|]/.test(EXPECTED_NIHAO + EXPECTED_LONG)
    && decodeText(EXPECTED_NIHAO).text === '你好'
    && decodeText(EXPECTED_LONG).text === LONG_PLAIN,
    JSON.stringify({ short: encodeText('你好'), long: encodeText(LONG_PLAIN) }));

  check('纯算法：自定义词表「突了我8」与参考站截图一致，解码返回值自带词表且不受外部设置影响',
    encodeText('你是谁', CUSTOM) === EXPECTED_CUSTOM_WEINISHUI
    && decodeText(EXPECTED_CUSTOM_WEINISHUI).text === '你是谁'
    && decodeText(EXPECTED_CUSTOM_WEINISHUI).tokens.join('') === '突了我8'
    && decodeText(EXPECTED_CUSTOM_NIHAO).tokens.join('') === '突了我8'
    && decodeText(EXPECTED_CUSTOM_NIHAO).text === '你好',
    JSON.stringify({
      customWei: encodeText('你是谁', CUSTOM),
      decoded: decodeText(EXPECTED_CUSTOM_WEINISHUI),
      customNi: decodeText(EXPECTED_CUSTOM_NIHAO)
    }));

  check('纯算法：emoji 明文与 emoji / ZWJ emoji 密语词往返正确，首尾空白与密文空白换行可忽略',
    decodeText(encodeText('鲸鱼🐳！', DEFAULT_TOKENS)).text === '鲸鱼🐳！'
    && decodeText(encodeText('你好', ['🐳', '鲸', '大', '肥'])).text === '你好'
    && decodeText(encodeText('你好', ['👨‍👩‍👧', '鱼', '大', '～'])).text === '你好'
    && decodeText(` \n ${EXPECTED_NIHAO.slice(0, 7)}\n${EXPECTED_NIHAO.slice(7)} \t`).text === '你好',
    JSON.stringify({ emoji: encodeText('鲸鱼🐳！'), family: encodeText('你好', ['👨‍👩‍👧', '鱼', '大', '～']) }));

  const invalidCases = [
    validateTokens(['大肥', '鱼', '～', '大']),
    validateTokens(['大', '大', '鱼', '～']),
    validateTokens([' ', '肥', '鱼', '～']),
    validateTokens(['\n', '肥', '鱼', '～']),
    validateTokens(['\u200B', '肥', '鱼', '～'])
  ];
  let badError = '';
  try {
    decodeText('～肥大肥大大大');
  } catch (error) {
    badError = error.code + ':' + error.message;
  }
  let mixedError = '';
  try {
    decodeText(EXPECTED_NIHAO.slice(0, 6) + '鲸' + EXPECTED_NIHAO.slice(7));
  } catch (error) {
    mixedError = error.code + ':' + error.message;
  }
  let truncatedError = '';
  try {
    decodeText(EXPECTED_NIHAO.slice(0, 20 - 2));
  } catch (error) {
    truncatedError = error.code + ':' + error.message;
  }
  check('校验与容错：多字 / 重复 / 空白 / 控制字符被拒，缺字、混字、长度异常报格式错误',
    invalidCases.every((result) => !result.ok)
    && invalidCases[0].message === '第 1 个密语词只能填 1 个字符或符号'
    && invalidCases[1].message === '第 2 个密语词与第 1 个重复了，请换一个字符'
    && invalidCases[1].invalidIndexes.join(',') === '0,1'
    && invalidCases[2].message === '第 1 个密语词不能为空'
    && invalidCases[4].message === '第 1 个密语词不能使用空白、换行或控制字符'
    && badError === 'BAD_FORMAT:密文格式不正确，请检查是否完整复制'
    && mixedError === 'BAD_FORMAT:密文格式不正确，请检查是否完整复制'
    && truncatedError === 'BAD_FORMAT:密文格式不正确，请检查是否完整复制',
    JSON.stringify({ invalidCases, badError, mixedError, truncatedError }));

  // ---------- 浏览器辅助 ----------
  async function openBay() {
    await t.goto('tool/mini-bay', 460);
    const cardReady = await waitFor(`Boolean(document.querySelector('[data-mb-open="whale-talk"]'))`, 6000);
    if (!cardReady) throw new Error('小工具舱摘要卡未就绪');
    await js(`document.querySelector('[data-mb-open="whale-talk"]').click(); true`);
    const ready = await waitFor(
      `Boolean(document.querySelector('.mod-mb-win[data-mb-win="whale-talk"]')) && Boolean(document.querySelector('.mod-wt-root'))`,
      9000
    );
    if (!ready) throw new Error('鲸语鲸言浮窗未就绪');
    await sleep(460);
  }

  const readWhale = () => js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    if (!root) return null;
    const plain = root.querySelector('[data-wt-plain]');
    const cipher = root.querySelector('[data-wt-cipher]');
    const status = root.querySelector('[data-wt-status]');
    const copyPlain = root.querySelector('[data-wt-copy="plain"]');
    const copyCipher = root.querySelector('[data-wt-copy="cipher"]');
    const clear = root.querySelector('[data-wt-clear]');
    const custom = root.querySelector('[data-wt-custom]');
    const settings = root.querySelector('[data-wt-settings]');
    const error = root.querySelector('[data-wt-error]');
    const done = root.querySelector('[data-wt-done]');
    const edit = root.querySelector('[data-wt-edit]');
    const fields = [...root.querySelectorAll('[data-wt-field]')];
    const storageDump = JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)])));
    return {
      plain: plain.value,
      cipher: cipher.value,
      plainCount: root.querySelector('[data-wt-plain-count]').textContent,
      cipherCount: root.querySelector('[data-wt-cipher-count]').textContent,
      status: root.querySelector('[data-wt-status-text]').textContent,
      tone: status.dataset.tone,
      plainCopyDisabled: copyPlain.disabled,
      cipherCopyDisabled: copyCipher.disabled,
      cipherCopied: copyCipher.dataset.copied,
      cipherCopyLabel: copyCipher.getAttribute('aria-label'),
      clearDisabled: clear.disabled,
      chips: [...root.querySelectorAll('[data-wt-chip]')].map((chip) => chip.textContent),
      tokensNote: root.querySelector('[data-wt-tokens-note]').textContent,
      settingsHidden: settings.hidden,
      customHidden: custom.hidden,
      editExpanded: edit.getAttribute('aria-expanded'),
      badge: root.querySelector('[data-wt-badge]').textContent,
      badgeTone: root.querySelector('[data-wt-badge]').dataset.tone,
      errorHidden: error.hidden,
      errorText: root.querySelector('[data-wt-error-text]').textContent,
      doneDisabled: done.disabled,
      customNote: root.querySelector('[data-wt-custom-note]').textContent,
      inputs: [...root.querySelectorAll('[data-wt-token-input]')].map((input) => input.value),
      invalidIndexes: fields.map((field, index) => field.classList.contains('is-invalid') ? index : -1).filter((index) => index >= 0),
      storageDump,
      focusedData: document.activeElement?.getAttribute('data-wt-edit') !== null,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);

  const setPlain = (value) => js(`(() => {
    const input = document.querySelector('[data-wt-plain]');
    input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);

  const setCipher = (value) => js(`(() => {
    const input = document.querySelector('[data-wt-cipher]');
    input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);

  const setTokenInputs = (values) => js(`(() => {
    const inputs = [...document.querySelectorAll('[data-wt-token-input]')];
    const values = ${JSON.stringify(values)};
    inputs.forEach((input, index) => { input.value = values[index]; });
    inputs[inputs.length - 1].dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);

  // ---------- 1. 卡片与默认状态 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openBay();
  const initial = await readWhale();
  const cardInfo = await js(`(() => {
    const grid = document.querySelector('.mod-mb-summary-grid');
    const cleaner = document.querySelector('[data-mb-open="text-cleaner"]');
    const whale = document.querySelector('[data-mb-open="whale-talk"]');
    const win = document.querySelector('.mod-mb-win[data-mb-win="whale-talk"]');
    const cr = cleaner.getBoundingClientRect();
    const wr = whale.getBoundingClientRect();
    const gr = grid.getBoundingClientRect();
    const ww = win.getBoundingClientRect();
    return {
      cardCount: document.querySelectorAll('.mod-mb-card').length,
      title: whale.querySelector('.mod-mb-card__title')?.textContent || '',
      code: whale.querySelector('.mod-mb-card__code')?.textContent || '',
      desc: whale.querySelector('.mod-mb-card__desc')?.textContent || '',
      badge: whale.querySelector('.mod-mb-badge')?.textContent || '',
      source: whale.dataset.source || '',
      iconSvg: Boolean(whale.querySelector('.mod-mb-card__icon svg')),
      featured: whale.classList.contains('mod-mb-card--featured'),
      belowCleaner: wr.top >= cr.top - 1 && wr.left >= cr.left - 1,
      cardWidth: wr.width,
      cleanerWidth: cr.width,
      gridWidth: gr.width,
      winWidth: ww.width,
      winVisible: ww.width > 300 && ww.height > 300,
      winInViewport: ww.left >= 0 && ww.top >= 0 && ww.right <= innerWidth && ww.bottom <= innerHeight,
      foot: whale.querySelector('.mod-mb-card__foot')?.textContent || ''
    };
  })()`);
  check('小工具舱第三张摘要卡「鲸语鲸言 / WHALE_TALK.EXE」点击后打开独立浮窗，默认词表与空状态正确',
    cardInfo.cardCount === 3
    && cardInfo.title === '鲸语鲸言'
    && cardInfo.code === 'WHALE_TALK.EXE'
    && cardInfo.desc.includes('鲸语密文')
    && cardInfo.badge === 'LOCAL'
    && cardInfo.source === 'local'
    && cardInfo.iconSvg
    && !cardInfo.featured
    && cardInfo.belowCleaner
    && Math.abs(cardInfo.cardWidth - cardInfo.cleanerWidth) < 2
    && Math.abs(cardInfo.winWidth - 480) < 2
    && cardInfo.winVisible
    && cardInfo.winInViewport
    && cardInfo.foot.includes('已打开')
    && initial.plain === ''
    && initial.cipher === ''
    && initial.plainCount === '0 字'
    && initial.cipherCount === '0 词'
    && initial.status === '等待输入'
    && initial.tone === 'idle'
    && initial.plainCopyDisabled
    && initial.cipherCopyDisabled
    && initial.clearDisabled
    && initial.chips.join('') === '大肥鱼～'
    && initial.tokensNote.includes('默认「大肥鱼～」')
    && initial.settingsHidden === false
    && initial.customHidden === true
    && initial.editExpanded === 'false',
    JSON.stringify({ cardInfo, initial }));

  // ---------- 2. 默认编码 / 解码 / 复制 / 清空 ----------
  await setPlain('你好');
  const typingPlain = await readWhale();
  check('输入明文即时更新字数并提示点击编码，编码按钮与清空按钮可用',
    typingPlain.plainCount === '2 字'
    && typingPlain.status === '明文已修改 · 点击「编码为鲸语」'
    && typingPlain.tone === 'idle'
    && typingPlain.clearDisabled === false
    && typingPlain.plainCopyDisabled === false,
    JSON.stringify({ count: typingPlain.plainCount, status: typingPlain.status }));

  await js(`document.querySelector('[data-wt-encode]').click(); true`);
  await sleep(90);
  const encoded = await readWhale();
  check('默认编码「你好」得到精确 20 词密文，无标点、无分隔符、无显式词表，状态显示字数与词数',
    encoded.cipher === EXPECTED_NIHAO
    && encoded.cipherCount === '20 词'
    && encoded.status === '编码完成 · 明文 2 字 → 鲸语 20 词'
    && encoded.tone === 'ok'
    && encoded.cipherCopyDisabled === false
    && !/[，。！？、；：,.!?;:#|]/.test(encoded.cipher)
    && encoded.cipher[0] === '～'
    && encoded.cipher.slice(0, 3) === '～肥大'
    && encoded.cipher.endsWith('鱼'),
    JSON.stringify({ cipher: encoded.cipher, count: encoded.cipherCount, status: encoded.status }));

  await js(`Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { window.__whaleCopied = text; } }
  }); true`);
  await js(`document.querySelector('[data-wt-copy="cipher"]').click(); true`);
  const copiedOk = await waitFor(`window.__whaleCopied === ${JSON.stringify(EXPECTED_NIHAO)}`, 3000);
  await sleep(80);
  const copied = await readWhale();
  check('复制鲸语：写入完整密文，图标按钮切为已复制反馈，状态临时提示',
    copiedOk
    && copied.cipherCopied === 'true'
    && copied.cipherCopyLabel === '已复制'
    && copied.status === '已复制鲸语'
    && copied.tone === 'ok',
    JSON.stringify({ copiedOk, label: copied.cipherCopyLabel, status: copied.status }));
  await sleep(1700);
  const copyReset = await readWhale();
  check('复制反馈约 1.6 秒后复原，编码汇总状态恢复',
    copyReset.cipherCopied === 'false'
    && copyReset.cipherCopyLabel === '复制鲸语'
    && copyReset.status === '编码完成 · 明文 2 字 → 鲸语 20 词',
    JSON.stringify({ label: copyReset.cipherCopyLabel, status: copyReset.status }));

  await setPlain('');
  await setCipher(` ${EXPECTED_NIHAO.slice(0, 9)}\n${EXPECTED_NIHAO.slice(9)} `);
  await js(`document.querySelector('[data-wt-decode]').click(); true`);
  await sleep(90);
  const decodedDefault = await readWhale();
  check('解码默认密文：忽略首尾空白与换行，还原「你好」并自动识别词表',
    decodedDefault.plain === '你好'
    && decodedDefault.status === '解码完成 · 密语词 大 / 肥 / 鱼 / ～'
    && decodedDefault.tone === 'ok'
    && decodedDefault.plainCount === '2 字'
    && decodedDefault.chips.join('') === '大肥鱼～',
    JSON.stringify({ plain: decodedDefault.plain, status: decodedDefault.status }));

  await setPlain(LONG_PLAIN);
  await js(`document.querySelector('[data-wt-encode]').click(); true`);
  await sleep(90);
  const encodedLong = await readWhale();
  await setPlain('');
  await js(`document.querySelector('[data-wt-decode]').click(); true`);
  await sleep(90);
  const decodedLong = await readWhale();
  check('含中文标点的长句编码为 84 词无标点密文，解码后原文标点与内容完整还原',
    encodedLong.cipher === EXPECTED_LONG
    && encodedLong.status === '编码完成 · 明文 10 字 → 鲸语 84 词'
    && !/[，。！？、；：,.!?;:#|]/.test(encodedLong.cipher)
    && decodedLong.plain === LONG_PLAIN,
    JSON.stringify({ len: encodedLong.cipher.length, status: encodedLong.status, plain: decodedLong.plain }));

  // ---------- 3. 自定义面板实时校验、实时编码与持久化 ----------
  await setPlain('你好');
  await js(`document.querySelector('[data-wt-encode]').click(); true`);
  await sleep(70);
  await js(`document.querySelector('[data-wt-edit]').click(); true`);
  await sleep(120);
  const customOpened = await readWhale();
  const customDesktop = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const panel = root.querySelector('[data-wt-custom]');
    const grid = root.querySelector('.mod-wt-custom__grid');
    return {
      panelVisible: panel.getBoundingClientRect().height > 0,
      gridColumns: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
      activeIndex: [...root.querySelectorAll('[data-wt-token-input]')].indexOf(document.activeElement)
    };
  })()`);
  check('点击「自定义」原地展开面板：设置条收起，4 个输入框回填当前词表，窄浮窗 2 列、焦点进入首位',
    customOpened.settingsHidden === true
    && customOpened.customHidden === false
    && customOpened.editExpanded === 'true'
    && customOpened.inputs.join('') === '大肥鱼～'
    && customOpened.badge === '4 / 4 已生效'
    && customOpened.badgeTone === 'ok'
    && customOpened.errorHidden === true
    && customOpened.doneDisabled === false
    && customDesktop.panelVisible
    && customDesktop.gridColumns === 2
    && customDesktop.activeIndex === 0,
    JSON.stringify({ customOpened, customDesktop }));

  await setTokenInputs(['大肥', '鱼', '～', '大']);
  await sleep(60);
  const invalidLongToken = await readWhale();
  check('多字词校验：第 1 格标红并提示只能填 1 个字符，完成置灰，当前词表与密文保持上一次有效值',
    invalidLongToken.errorHidden === false
    && invalidLongToken.errorText === '第 1 个密语词只能填 1 个字符或符号'
    && invalidLongToken.invalidIndexes.join(',') === '0'
    && invalidLongToken.doneDisabled === true
    && invalidLongToken.badge === '需要修正'
    && invalidLongToken.badgeTone === 'err'
    && invalidLongToken.chips.join('') === '大肥鱼～'
    && invalidLongToken.cipher === EXPECTED_NIHAO
    && !invalidLongToken.storageDump.includes(TOKENS_KEY),
    JSON.stringify({ error: invalidLongToken.errorText, invalid: invalidLongToken.invalidIndexes, done: invalidLongToken.doneDisabled }));

  await setTokenInputs(['突', '了', '突', '8']);
  await sleep(60);
  const invalidDuplicate = await readWhale();
  check('重复词校验：重复两格同时标红，明确提示冲突位置，完成仍置灰',
    invalidDuplicate.errorHidden === false
    && invalidDuplicate.errorText === '第 3 个密语词与第 1 个重复了，请换一个字符'
    && invalidDuplicate.invalidIndexes.join(',') === '0,2'
    && invalidDuplicate.doneDisabled === true
    && invalidDuplicate.chips.join('') === '大肥鱼～'
    && invalidDuplicate.cipher === EXPECTED_NIHAO,
    JSON.stringify({ error: invalidDuplicate.errorText, invalid: invalidDuplicate.invalidIndexes }));

  await setTokenInputs([' ', '了', '我', '8']);
  await sleep(60);
  const invalidBlank = await readWhale();
  check('空白词校验：第 1 格标红并提示不能为空，不应用非法词表',
    invalidBlank.errorText === '第 1 个密语词不能为空'
    && invalidBlank.invalidIndexes.join(',') === '0'
    && invalidBlank.doneDisabled === true
    && invalidBlank.chips.join('') === '大肥鱼～',
    JSON.stringify({ error: invalidBlank.errorText, invalid: invalidBlank.invalidIndexes }));

  await setTokenInputs(CUSTOM);
  await sleep(100);
  const validCustom = await readWhale();
  check('输入合法 4 词「突了我8」立即生效：重新编码明文、状态更新、只保存合法词表且不存明文密文',
    validCustom.errorHidden === true
    && validCustom.badge === '4 / 4 已生效'
    && validCustom.badgeTone === 'ok'
    && validCustom.doneDisabled === false
    && validCustom.invalidIndexes.length === 0
    && validCustom.chips.join('') === '突了我8'
    && validCustom.tokensNote === '自定义词表 · 分享时需使用相同 4 个字符'
    && validCustom.cipher === EXPECTED_CUSTOM_NIHAO
    && validCustom.status === '密语词已更新 · 已按新词表重新编码'
    && validCustom.tone === 'ok'
    && validCustom.storageDump.includes(TOKENS_KEY)
    && validCustom.storageDump.includes('突')
    && validCustom.storageDump.includes('8')
    && !validCustom.storageDump.includes('你好')
    && !validCustom.storageDump.includes(EXPECTED_CUSTOM_NIHAO)
    && !validCustom.storageDump.includes(EXPECTED_NIHAO),
    JSON.stringify({ cipher: validCustom.cipher, status: validCustom.status, storage: validCustom.storageDump }));

  // 当前设置是自定义词表时，解码旧的默认词密文
  await setCipher(EXPECTED_NIHAO);
  await js(`document.querySelector('[data-wt-decode]').click(); true`);
  await sleep(90);
  const decodeOldDefault = await readWhale();
  check('关键兼容：当前词表是「突了我8」，粘贴默认「大肥鱼～」的旧密文仍自动识别并解回「你好」',
    decodeOldDefault.plain === '你好'
    && decodeOldDefault.status === '解码完成 · 密语词 大 / 肥 / 鱼 / ～'
    && decodeOldDefault.chips.join('') === '突了我8',
    JSON.stringify({ plain: decodeOldDefault.plain, status: decodeOldDefault.status, chips: decodeOldDefault.chips }));

  await js(`document.querySelector('[data-wt-done]').click(); true`);
  await sleep(80);
  const closedCustom = await readWhale();
  check('点击「完成」仅收起面板并归还焦点，保留当前自定义词表与密文',
    closedCustom.customHidden === true
    && closedCustom.settingsHidden === false
    && closedCustom.editExpanded === 'false'
    && closedCustom.chips.join('') === '突了我8'
    && closedCustom.cipher === EXPECTED_NIHAO
    && closedCustom.plain === '你好'
    && closedCustom.focusedData === true,
    JSON.stringify({ customHidden: closedCustom.customHidden, settingsHidden: closedCustom.settingsHidden, focused: closedCustom.focusedData }));

  // ---------- 4. 离开重进：仅词表持久化、不重复挂载 ----------
  await setPlain('你好');
  await setCipher(EXPECTED_CUSTOM_NIHAO);
  await t.goto('tools', 450);
  await waitFor(`Boolean(document.querySelector('#tool-list .module-card'))`, 5000);
  await openBay();
  const reentered = await readWhale();
  const reenteredDom = await js(`({
    cards: document.querySelectorAll('.mod-mb-card').length,
    whales: document.querySelectorAll('.mod-wt-root').length,
    styles: document.querySelectorAll('link[data-mini-tool-style]').length,
    whaleCardReady: document.querySelector('.mod-mb-win[data-mb-win="whale-talk"]')?.dataset.state === 'ready'
  })`);
  check('离开再进入：自定义词表保留，明文密文清空，卡片与样式不重复挂载，localStorage 无输入内容',
    reentered.plain === ''
    && reentered.cipher === ''
    && reentered.plainCount === '0 字'
    && reentered.cipherCount === '0 词'
    && reentered.status === '等待输入'
    && reentered.chips.join('') === '突了我8'
    && reentered.tokensNote === '自定义词表 · 分享时需使用相同 4 个字符'
    && reenteredDom.cards === 3
    && reenteredDom.whales === 1
    && reenteredDom.styles === 1
    && reenteredDom.whaleCardReady
    && !reentered.storageDump.includes('你好')
    && !reentered.storageDump.includes(EXPECTED_CUSTOM_NIHAO)
    && !reentered.storageDump.includes(EXPECTED_NIHAO),
    JSON.stringify({ reentered, reenteredDom }));

  // ---------- 5. 恢复默认 & 反向兼容（默认设置解自定义密文） ----------
  await js(`document.querySelector('[data-wt-edit]').click(); true`);
  await sleep(80);
  const reopenedCustom = await readWhale();
  await js(`document.querySelector('[data-wt-reset]').click(); true`);
  await sleep(100);
  const resetDefault = await readWhale();
  await js(`document.querySelector('[data-wt-done]').click(); true`);
  await sleep(70);
  await setCipher(EXPECTED_CUSTOM_NIHAO);
  await js(`document.querySelector('[data-wt-decode]').click(); true`);
  await sleep(90);
  const decodeOldCustom = await readWhale();
  check('恢复默认后「突了我8」旧密文仍自动识别并解回「你好」，当前词表保持默认',
    reopenedCustom.inputs.join('') === '突了我8'
    && resetDefault.inputs.join('') === '大肥鱼～'
    && resetDefault.chips.join('') === '大肥鱼～'
    && resetDefault.status === '已恢复默认密语词'
    && resetDefault.tone === 'ok'
    && resetDefault.errorHidden === true
    && resetDefault.doneDisabled === false
    && resetDefault.storageDump.includes(TOKENS_KEY)
    && resetDefault.storageDump.includes('肥')
    && decodeOldCustom.plain === '你好'
    && decodeOldCustom.status === '解码完成 · 密语词 突 / 了 / 我 / 8'
    && decodeOldCustom.chips.join('') === '大肥鱼～',
    JSON.stringify({ reopened: reopenedCustom.inputs, reset: resetDefault.chips, decoded: decodeOldCustom.status }));

  // ---------- 6. 报错状态与清空 ----------
  await setPlain('');
  await setCipher(EXPECTED_NIHAO.slice(0, 8));
  await js(`document.querySelector('[data-wt-decode]').click(); true`);
  await sleep(80);
  const shortCipher = await readWhale();
  await setCipher(EXPECTED_NIHAO.slice(0, 6) + '鲸' + EXPECTED_NIHAO.slice(7));
  await js(`document.querySelector('[data-wt-decode]').click(); true`);
  await sleep(80);
  const mixedCipher = await readWhale();
  check('异常密文解码：缺字或混入非词表字符时明确报格式错误并标黄，不覆盖已有明文',
    shortCipher.status === '密文格式不正确，请检查是否完整复制'
    && shortCipher.tone === 'warn'
    && shortCipher.plain === ''
    && mixedCipher.status === '密文格式不正确，请检查是否完整复制'
    && mixedCipher.tone === 'warn'
    && mixedCipher.plain === '',
    JSON.stringify({ short: shortCipher.status, mixed: mixedCipher.status, tone: mixedCipher.tone }));

  await setPlain('临时明文');
  await setCipher(EXPECTED_NIHAO);
  await js(`document.querySelector('[data-wt-clear]').click(); true`);
  await sleep(80);
  const cleared = await readWhale();
  check('清空按钮同时清空两侧内容与计数，禁用复制 / 清空并显示已清空；localStorage 仍不保存输入',
    cleared.plain === ''
    && cleared.cipher === ''
    && cleared.plainCount === '0 字'
    && cleared.cipherCount === '0 词'
    && cleared.status === '已清空'
    && cleared.plainCopyDisabled
    && cleared.cipherCopyDisabled
    && cleared.clearDisabled
    && !cleared.storageDump.includes('临时明文')
    && !cleared.storageDump.includes(EXPECTED_NIHAO),
    JSON.stringify({ status: cleared.status, storage: cleared.storageDump }));

  // ---------- 7. 桌面布局 / 主题 / 高对比 / 减弱动效 ----------
  await setPlain('你好');
  await setCipher(EXPECTED_NIHAO);
  const desktop = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const win = root.closest('.mod-mb-win');
    const wr = win.getBoundingClientRect();
    const converter = root.querySelector('.mod-wt-converter');
    const panes = [...root.querySelectorAll('.mod-wt-pane')].map((pane) => pane.getBoundingClientRect());
    const actions = root.querySelector('.mod-wt-actions');
    const buttons = [...root.querySelectorAll('[data-wt-encode], [data-wt-decode]')];
    const brs = buttons.map((b) => b.getBoundingClientRect());
    const copy = root.querySelector('[data-wt-copy="cipher"]').getBoundingClientRect();
    const clear = root.querySelector('[data-wt-clear]').getBoundingClientRect();
    const edit = root.querySelector('[data-wt-edit]').getBoundingClientRect();
    const allButtons = [...root.querySelectorAll('button')];
    const outside = allButtons.filter((button) => {
      if (!button.getClientRects().length) return false;
      const r = button.getBoundingClientRect();
      return r.left < wr.left - 0.5 || r.right > wr.right + 0.5 || r.width < 1;
    }).map((button) => button.getAttribute('aria-label') || button.textContent.trim().slice(0, 10));
    const body = root.closest('.mod-mb-win__body');
    return {
      winWidth: Math.round(wr.width),
      winInViewport: wr.left >= 0 && wr.top >= 0 && wr.right <= innerWidth && wr.bottom <= innerHeight,
      columns: getComputedStyle(converter).gridTemplateColumns.split(' ').filter(Boolean).length,
      stacked: panes[1].top >= panes[0].bottom - 1,
      actionsDirection: getComputedStyle(actions).flexDirection,
      buttonsSameRow: Math.abs(brs[0].top - brs[1].top) < 1.5,
      buttonHeights: brs.map((r) => r.height),
      buttonWidths: brs.map((r) => Math.round(r.width)),
      encodeArrow: getComputedStyle(buttons[0].querySelector('svg')).transform,
      decodeArrow: getComputedStyle(buttons[1].querySelector('svg')).transform,
      encodeIconPath: buttons[0].querySelector('svg path').getAttribute('d'),
      decodeIconPath: buttons[1].querySelector('svg path').getAttribute('d'),
      plainFont: parseFloat(getComputedStyle(root.querySelector('[data-wt-plain]')).fontSize),
      cipherFont: parseFloat(getComputedStyle(root.querySelector('[data-wt-cipher]')).fontSize),
      copySize: [copy.width, copy.height],
      clearHeight: clear.height,
      editHeight: edit.height,
      outside,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bodyOverflow: body.scrollWidth - body.clientWidth
    };
  })()`);
  check('480 桌面浮窗：鲸语鲸言按容器查询收为单列，两按钮同排 44px、控件不超出窗外且无横向溢出',
    desktop.winWidth >= 478 && desktop.winWidth <= 482
    && desktop.winInViewport
    && desktop.columns === 1
    && desktop.stacked
    && desktop.actionsDirection === 'row'
    && desktop.buttonsSameRow
    && desktop.buttonHeights.every((h) => h >= 43.5)
    && desktop.buttonWidths[0] > 100 && desktop.buttonWidths[1] > 100
    && desktop.encodeArrow !== 'none'
    && desktop.decodeArrow === desktop.encodeArrow
    && desktop.encodeIconPath.startsWith('M5 12h13')
    && desktop.decodeIconPath.startsWith('M19 12H6')
    && desktop.plainFont === 16
    && desktop.cipherFont === 16
    && desktop.copySize.every((size) => size >= 43.5)
    && desktop.clearHeight >= 43.5
    && desktop.editHeight >= 43.5
    && desktop.outside.length === 0
    && desktop.overflow <= 1
    && desktop.bodyOverflow <= 1,
    JSON.stringify(desktop));
  await t.shot('whale-desktop.png');

  await js(`document.querySelector('[data-wt-edit]').click(); true`);
  await sleep(120);
  const customDesktopShot = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const win = root.closest('.mod-mb-win').getBoundingClientRect();
    const panel = root.querySelector('[data-wt-custom]');
    const pr = panel.getBoundingClientRect();
    const grid = root.querySelector('.mod-wt-custom__grid');
    const reset = root.querySelector('[data-wt-reset]').getBoundingClientRect();
    const done = root.querySelector('[data-wt-done]').getBoundingClientRect();
    return {
      panelHeight: pr.height,
      gridColumns: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
      sameRow: Math.abs(reset.top - done.top) < 1.5,
      withinWin: pr.left >= win.left - 0.5 && pr.right <= win.right + 0.5,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await t.shot('whale-desktop-custom.png');
  await js(`document.querySelector('[data-wt-done]').click(); true`);
  await sleep(70);
  check('480 浮窗内自定义面板：2×2 密语词格，恢复默认 / 完成等宽同排且不溢出',
    customDesktopShot.panelHeight > 80
    && customDesktopShot.gridColumns === 2
    && customDesktopShot.sameRow
    && customDesktopShot.withinWin
    && customDesktopShot.overflow <= 1,
    JSON.stringify(customDesktopShot));

  await js(`document.documentElement.dataset.accent = 'pink'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(160);
  const themePink = await js(`(() => {
    const chip = document.querySelector('[data-wt-chip]');
    const encode = document.querySelector('[data-wt-encode]');
    return {
      chipColor: getComputedStyle(chip).color,
      chipBg: getComputedStyle(chip).backgroundColor,
      encodeBg: getComputedStyle(encode).backgroundImage,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`document.documentElement.dataset.accent = 'cyan'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(140);
  check('赛博粉主题下仍保留小工具舱自己的薄荷识别色，布局不溢出',
    themePink.chipColor === 'rgb(116, 255, 208)'
    && themePink.chipBg.includes('116, 255, 208')
    && themePink.encodeBg.includes('125, 255, 211')
    && themePink.overflow <= 1,
    JSON.stringify(themePink));

  await js(`document.querySelector('[data-wt-edit]').click(); true`);
  await sleep(80);
  await js(`document.documentElement.dataset.contrast = 'high'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await waitFor(`getComputedStyle(document.querySelector('[data-wt-encode]')).backgroundColor === 'rgb(116, 255, 208)'`, 2500);
  await sleep(120);
  const highContrast = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const pane = root.querySelector('.mod-wt-pane');
    const plain = root.querySelector('[data-wt-plain]');
    const encode = root.querySelector('[data-wt-encode]');
    const decode = root.querySelector('[data-wt-decode]');
    const chip = root.querySelector('[data-wt-chip]');
    const field = root.querySelector('[data-wt-field]');
    const done = root.querySelector('[data-wt-done]');
    return {
      paneBg: getComputedStyle(pane).backgroundColor,
      paneBorder: getComputedStyle(pane).borderTopColor,
      plainBg: getComputedStyle(plain).backgroundColor,
      plainColor: getComputedStyle(plain).color,
      encodeBg: getComputedStyle(encode).backgroundColor,
      encodeColor: getComputedStyle(encode).color,
      decodeBg: getComputedStyle(decode).backgroundColor,
      decodeBorder: getComputedStyle(decode).borderTopColor,
      chipBg: getComputedStyle(chip).backgroundColor,
      chipColor: getComputedStyle(chip).color,
      fieldBg: getComputedStyle(field).backgroundColor,
      fieldBorder: getComputedStyle(field).borderTopColor,
      doneBg: getComputedStyle(done).backgroundColor,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`delete document.documentElement.dataset.contrast; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(140);
  await js(`document.querySelector('[data-wt-done]').click(); true`);
  await sleep(70);
  check('高对比模式：卡片 / 输入框 / 自定义格为纯色深底白框，编码与完成按钮实心薄荷，无溢出',
    highContrast.paneBg === 'rgb(11, 17, 27)'
    && highContrast.paneBorder === 'rgb(255, 255, 255)'
    && highContrast.plainBg === 'rgb(11, 17, 27)'
    && highContrast.plainColor === 'rgb(255, 255, 255)'
    && highContrast.encodeBg === 'rgb(116, 255, 208)'
    && highContrast.encodeColor === 'rgb(4, 19, 26)'
    && highContrast.decodeBg === 'rgb(11, 17, 27)'
    && highContrast.decodeBorder === 'rgb(255, 255, 255)'
    && highContrast.chipBg === 'rgb(11, 17, 27)'
    && highContrast.chipColor === 'rgb(116, 255, 208)'
    && highContrast.fieldBg === 'rgb(11, 17, 27)'
    && highContrast.fieldBorder === 'rgb(255, 255, 255)'
    && highContrast.doneBg === 'rgb(116, 255, 208)'
    && highContrast.overflow <= 1,
    JSON.stringify(highContrast));

  await t.setReducedMotion(true);
  await js(`document.querySelector('[data-wt-edit]').click(); true`);
  await sleep(100);
  const reduced = await js(`(() => {
    const panel = document.querySelector('[data-wt-custom]');
    const done = document.querySelector('[data-wt-done]');
    const transition = getComputedStyle(done).transitionDuration.split(',').map((value) => parseFloat(value));
    return {
      animationName: getComputedStyle(panel).animationName,
      maxTransition: Math.max(...transition),
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`document.querySelector('[data-wt-done]').click(); true`);
  await sleep(60);
  await t.setReducedMotion(false);
  check('prefers-reduced-motion：自定义面板展开动画关闭、按钮过渡降为瞬时',
    reduced.animationName === 'none' && reduced.maxTransition <= 0.01 && reduced.overflow <= 1,
    JSON.stringify(reduced));

  // ---------- 8. 手机 390 / 320 / 矮横屏 ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  await setPlain('你好');
  await setCipher(EXPECTED_NIHAO);
  const mobile390 = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const card = root.closest('.mod-mb-win, .mod-mb-sheet');
    const cr = card.getBoundingClientRect();
    const converter = root.querySelector('.mod-wt-converter');
    const panes = [...root.querySelectorAll('.mod-wt-pane')].map((pane) => pane.getBoundingClientRect());
    const actions = root.querySelector('.mod-wt-actions');
    const buttons = [...root.querySelectorAll('[data-wt-encode], [data-wt-decode]')];
    const brs = buttons.map((b) => b.getBoundingClientRect());
    const copy = root.querySelector('[data-wt-copy="cipher"]').getBoundingClientRect();
    const clear = root.querySelector('[data-wt-clear]').getBoundingClientRect();
    const edit = root.querySelector('[data-wt-edit]').getBoundingClientRect();
    const allButtons = [...root.querySelectorAll('button')];
    const outside = allButtons.filter((button) => {
      if (!button.getClientRects().length) return false;
      const r = button.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || r.width < 1;
    }).map((button) => button.getAttribute('aria-label') || button.textContent.trim().slice(0, 8));
    const body = root.closest('.mod-mb-sheet__body') || root.closest('.mod-mb-sheet');
    return {
      columns: getComputedStyle(converter).gridTemplateColumns.split(' ').filter(Boolean).length,
      stacked: panes[1].top >= panes[0].bottom - 1,
      actionsDirection: getComputedStyle(actions).flexDirection,
      buttonsSameRow: Math.abs(brs[0].top - brs[1].top) < 1.5,
      buttonHeights: brs.map((r) => r.height),
      buttonWidths: brs.map((r) => Math.round(r.width)),
      encodeArrow: getComputedStyle(buttons[0].querySelector('svg')).transform,
      decodeArrow: getComputedStyle(buttons[1].querySelector('svg')).transform,
      encodeIconPath: buttons[0].querySelector('svg path').getAttribute('d'),
      decodeIconPath: buttons[1].querySelector('svg path').getAttribute('d'),
      plainFont: parseFloat(getComputedStyle(root.querySelector('[data-wt-plain]')).fontSize),
      cipherFont: parseFloat(getComputedStyle(root.querySelector('[data-wt-cipher]')).fontSize),
      copySize: [copy.width, copy.height],
      clearHeight: clear.height,
      editHeight: edit.height,
      outside,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bodyOverflow: body.scrollWidth - body.clientWidth,
      cardLeft: cr.left,
      cardRight: cr.right,
      cardWidth: cr.width
    };
  })()`);
  check('390 手机底部抽屉：上下堆叠两输入区与一行两枚按钮，箭头朝下 / 上，触控 ≥44px、输入 16px、无溢出',
    mobile390.bodyOverflow <= 1
    && mobile390.cardWidth >= 360
    && mobile390.columns === 1
    && mobile390.stacked
    && mobile390.actionsDirection === 'row'
    && mobile390.buttonsSameRow
    && mobile390.buttonHeights.every((h) => h >= 43.5)
    && mobile390.buttonWidths[0] > 100 && mobile390.buttonWidths[1] > 100
    && mobile390.encodeArrow !== 'none'
    && mobile390.decodeArrow === mobile390.encodeArrow
    && mobile390.encodeIconPath.startsWith('M5 12h13')
    && mobile390.decodeIconPath.startsWith('M19 12H6')
    && mobile390.plainFont === 16
    && mobile390.cipherFont === 16
    && mobile390.copySize.every((size) => size >= 43.5)
    && mobile390.clearHeight >= 43.5
    && mobile390.editHeight >= 43.5
    && mobile390.outside.length === 0
    && mobile390.overflow <= 1
    && mobile390.cardLeft >= 0
    && mobile390.cardRight <= 390.5,
    JSON.stringify(mobile390));
  await js(`document.querySelector('[data-mini-tool="whale-talk"]').scrollIntoView({ block: 'start' }); true`);
  await sleep(160);
  await js(`document.querySelector('[data-wt-custom]').scrollIntoView({ block: 'nearest' }); true`);
  await sleep(80);
  await t.shot('whale-mobile-390.png');

  await js(`document.querySelector('[data-wt-edit]').click(); true`);
  await sleep(110);
  const mobileCustom = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const card = root.closest('.mod-mb-win, .mod-mb-sheet').getBoundingClientRect();
    const panel = root.querySelector('[data-wt-custom]');
    const pr = panel.getBoundingClientRect();
    const grid = root.querySelector('.mod-wt-custom__grid');
    const fields = [...root.querySelectorAll('[data-wt-field]')].map((field) => field.getBoundingClientRect());
    const reset = root.querySelector('[data-wt-reset]').getBoundingClientRect();
    const done = root.querySelector('[data-wt-done]').getBoundingClientRect();
    const buttons = [...panel.querySelectorAll('button')];
    return {
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length,
      fieldHeights: fields.map((r) => r.height),
      inputsFont: parseFloat(getComputedStyle(root.querySelector('[data-wt-token-input]')).fontSize),
      resetHeight: reset.height,
      doneHeight: done.height,
      sameRow: Math.abs(reset.top - done.top) < 1.5,
      withinCard: pr.left >= card.left - 0.5 && pr.right <= card.right + 0.5,
      outside: buttons.filter((button) => {
        const r = button.getBoundingClientRect();
        return r.left < card.left - 0.5 || r.right > card.right + 0.5;
      }).length,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`document.querySelector('[data-wt-custom]').scrollIntoView({ block: 'nearest' }); true`);
  await sleep(100);
  await t.shot('whale-mobile-custom-390.png');
  await js(`document.querySelector('[data-wt-done]').click(); true`);
  await sleep(60);
  check('390 手机自定义面板：2×2 格子，输入 16px，格子与按钮触控 ≥44px，恢复默认 / 完成等宽同排且不溢出',
    mobileCustom.columns === 2
    && mobileCustom.fieldHeights.every((h) => h >= 43.5)
    && mobileCustom.inputsFont === 16
    && mobileCustom.resetHeight >= 43.5
    && mobileCustom.doneHeight >= 43.5
    && mobileCustom.sameRow
    && mobileCustom.withinCard
    && mobileCustom.outside === 0
    && mobileCustom.overflow <= 1,
    JSON.stringify(mobileCustom));

  await t.setViewport(320, 720, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  await setPlain('你好');
  await setCipher(EXPECTED_NIHAO);
  const mobile320 = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const card = root.closest('.mod-mb-win, .mod-mb-sheet').getBoundingClientRect();
    const settings = root.querySelector('[data-wt-settings]').getBoundingClientRect();
    const chips = [...root.querySelectorAll('[data-wt-chip]')].map((chip) => chip.getBoundingClientRect());
    const chipsOverflow = [...root.querySelectorAll('[data-wt-chip]')].filter((chip) => chip.scrollWidth > chip.clientWidth + 1).length;
    const buttons = [...root.querySelectorAll('button')];
    const outside = buttons.filter((button) => {
      if (!button.getClientRects().length) return false;
      const r = button.getBoundingClientRect();
      return r.left < card.left - 0.5 || r.right > card.right + 0.5 || button.scrollWidth > button.clientWidth + 1;
    }).map((button) => button.textContent.trim().slice(0, 10));
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      cardLeft: card.left,
      cardRight: card.right,
      chipsWithin: chips.every((r) => r.left >= settings.left - 0.5 && r.right <= settings.right + 0.5),
      chipCount: chips.length,
      chipsOverflow,
      outside,
      converterCols: getComputedStyle(root.querySelector('.mod-wt-converter')).gridTemplateColumns.split(' ').filter(Boolean).length,
      encodeHeight: root.querySelector('[data-wt-encode]').getBoundingClientRect().height,
      decodeHeight: root.querySelector('[data-wt-decode]').getBoundingClientRect().height
    };
  })()`);
  await js(`document.querySelector('[data-wt-edit]').click(); true`);
  await sleep(100);
  const mobile320Custom = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const card = root.closest('.mod-mb-win, .mod-mb-sheet').getBoundingClientRect();
    const panel = root.querySelector('[data-wt-custom]').getBoundingClientRect();
    const fields = [...root.querySelectorAll('[data-wt-field]')].map((field) => field.getBoundingClientRect());
    const buttons = [...root.querySelectorAll('[data-wt-custom] button')];
    return {
      columns: getComputedStyle(root.querySelector('.mod-wt-custom__grid')).gridTemplateColumns.split(' ').filter(Boolean).length,
      fieldsWithin: fields.every((r) => r.left >= panel.left - 0.5 && r.right <= panel.right + 0.5),
      fieldHeights: fields.map((r) => r.height),
      outside: buttons.filter((button) => {
        const r = button.getBoundingClientRect();
        return r.left < card.left - 0.5 || r.right > card.right + 0.5;
      }).length,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`document.querySelector('[data-wt-custom]').scrollIntoView({ block: 'nearest' }); true`);
  await sleep(100);
  await t.shot('whale-mobile-320.png');
  await js(`document.querySelector('[data-wt-done]').click(); true`);
  await sleep(60);
  check('320 窄屏：词表条与自定义 2×2 格完整收在卡片内，不溢出且按钮文字不被裁切',
    mobile320.overflow <= 1
    && mobile320.cardLeft >= 0
    && mobile320.cardRight <= 320.5
    && mobile320.chipsWithin
    && mobile320.chipCount === 4
    && mobile320.chipsOverflow === 0
    && mobile320.outside.length === 0
    && mobile320.converterCols === 1
    && mobile320.encodeHeight >= 43.5
    && mobile320.decodeHeight >= 43.5
    && mobile320Custom.columns === 2
    && mobile320Custom.fieldsWithin
    && mobile320Custom.fieldHeights.every((h) => h >= 43.5)
    && mobile320Custom.outside === 0
    && mobile320Custom.overflow <= 1,
    JSON.stringify({ mobile320, mobile320Custom }));

  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await openBay();
  const landscape = await js(`(() => {
    const root = document.querySelector('.mod-wt-root');
    const sheet = root.closest('.mod-mb-sheet');
    const card = sheet.getBoundingClientRect();
    const body = sheet.querySelector('.mod-mb-sheet__body');
    const buttons = [...root.querySelectorAll('button')];
    return {
      sheetVisible: Boolean(sheet) && card.width > 300 && card.height > 120,
      sheetInViewport: card.left >= 0 && card.right <= innerWidth + 0.5 && card.bottom <= innerHeight + 0.5,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
      columns: getComputedStyle(root.querySelector('.mod-wt-converter')).gridTemplateColumns.split(' ').filter(Boolean).length,
      cardLeft: card.left,
      cardRight: card.right,
      innerWidth,
      outside: buttons.filter((button) => {
        if (!button.getClientRects().length) return false;
        const r = button.getBoundingClientRect();
        return r.left < card.left - 0.5 || r.right > card.right + 0.5;
      }).length,
      buttonMin: Math.min(...[...root.querySelectorAll('[data-wt-encode], [data-wt-decode]')].map((b) => b.getBoundingClientRect().height))
    };
  })()`);
  check('844×390 矮横屏：改用底部抽屉，宽抽屉内保持三栏，按钮 ≥44px，无横向溢出',
    landscape.sheetVisible
    && landscape.sheetInViewport
    && landscape.overflow <= 1
    && landscape.bodyOverflow <= 1
    && landscape.columns === 3
    && landscape.cardLeft >= 0
    && landscape.cardRight <= landscape.innerWidth + 0.5
    && landscape.outside === 0
    && landscape.buttonMin >= 43.5,
    JSON.stringify(landscape));

  // ---------- 9. 损坏的 localStorage 兜底 ----------
  await js(`localStorage.setItem(${JSON.stringify(TOKENS_KEY)}, JSON.stringify(['大肥', '鱼', '～', '大'])); true`);
  await openBay();
  const fallback = await readWhale();
  check('localStorage 中词表损坏或多字时加载自动回退默认「大肥鱼～」，不报错',
    fallback.chips.join('') === '大肥鱼～'
    && fallback.tokensNote.includes('默认「大肥鱼～」')
    && fallback.status === '等待输入'
    && fallback.overflow <= 1,
    JSON.stringify({ chips: fallback.chips, status: fallback.status, note: fallback.tokensNote }));

  check('交互与控制台无异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));

  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
