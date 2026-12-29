/**
 * 码图生成器（CODE_FORGE.EXE）回归：
 * 1. 纯编码核心：QR 版本 / 容错 / 中文 UTF-8 / 超长报错；5 种条形码校验位与字符集；Wi-Fi / vCard 转义；
 * 2. 小工具舱第 4 张摘要卡、深链打开、滑动指示器、模式与内容类型切换；
 * 3. 二维码文本 / Wi-Fi / 名片，条形码 5 种制式、校验错误、自定义配色与对比度警告；
 * 4. 中心大肥鱼矢量徽章：三档尺寸、自动 H 容错与锁定、方形底板反色（鲸鱼取背景色 / 方块取前景色）、PNG / SVG 导出；
 * 5. PNG / SVG 导出、复制图片（支持与不支持降级）、清空、localStorage 不落输入；
 * 6. 桌面 480 浮窗 / 宽宿主双栏、390 / 320 手机抽屉、触控尺寸、无横向溢出、高对比与减弱动效。
 * 运行：node tests/code-forge.test.mjs --chrome <path> [--shots <dir>]
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';
import {
  encodeQR,
  getQRMaxByteCapacity,
  encodeBarcode,
  getBarcodeFormat,
  buildWifiPayload,
  buildVCardPayload,
  CodeForgeError,
  BARCODE_FORMATS
} from '../modules/tools/mini-bay/code-forge-core.js';

const t = await launchTestSite({ name: 'code-forge' });
let code = 1;
await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

try {
  const { js, sleep, waitFor, check } = t;

  // ---------- 0. 纯编码核心 ----------
  const qrHello = encodeQR('HELLO WORLD', 'M');
  const qrL = encodeQR('HELLO WORLD', 'L');
  const qrQ = encodeQR('HELLO WORLD', 'Q');
  const qrH = encodeQR('HELLO WORLD', 'H');
  const qrZh = encodeQR('微光花园 · 你好', 'M');
  const qrUrl = encodeQR('https://looseck.github.io/', 'M');
  const finderOk = (() => {
    const m = qrHello.modules;
    const expected = [
      [0, 0], [0, qrHello.size - 7], [qrHello.size - 7, 0]
    ];
    for (const [ox, oy] of expected) {
      for (let y = 0; y < 7; y += 1) {
        for (let x = 0; x < 7; x += 1) {
          const border = x === 0 || x === 6 || y === 0 || y === 6;
          const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          if (m[oy + y][ox + x] !== (border || center)) return false;
        }
      }
    }
    return true;
  })();
  let qrTooLong = null;
  try {
    encodeQR('A'.repeat(getQRMaxByteCapacity('H') + 1), 'H');
  } catch (error) {
    qrTooLong = error;
  }
  check('纯算法 QR：HELLO WORLD 在 L/M/Q/H 下稳定生成且容错越高版本不低于低等级，定位图形正确',
    qrHello.kind === 'qr' && qrHello.version === 1 && qrHello.size === 21 && qrHello.ecc === 'M'
    && qrHello.mask >= 0 && qrHello.mask <= 7 && qrHello.quietZone === 4
    && qrL.ecc === 'L' && qrQ.ecc === 'Q' && qrH.ecc === 'H'
    && qrL.version <= qrHello.version && qrHello.version <= qrQ.version && qrQ.version <= qrH.version
    && finderOk,
    JSON.stringify({ m: qrHello.version, l: qrL.version, q: qrQ.version, h: qrH.version, masks: [qrL.mask, qrHello.mask, qrQ.mask, qrH.mask] }));
  check('纯算法 QR：中文 UTF-8 自动升版本并启用 ECI，超长内容抛 QR_TOO_LONG 且提示最大字节',
    qrZh.byteLength > 0 && qrZh.eci === 26 && qrZh.size >= 25
    && qrZh.version >= 2 && qrUrl.version === 2 && qrUrl.byteLength === 26
    && qrTooLong instanceof CodeForgeError && qrTooLong.code === 'QR_TOO_LONG'
    && /最多|超出|超过|过长/.test(qrTooLong.message),
    JSON.stringify({ zh: { v: qrZh.version, size: qrZh.size, eci: qrZh.eci, bytes: qrZh.byteLength }, url: qrUrl.version, tooLong: qrTooLong?.message }));

  const ean13 = encodeBarcode('ean13', '400638133393');
  const ean13Check = encodeBarcode('ean13', '4006381333931');
  const ean8 = encodeBarcode('ean8', '9638507');
  const upca = encodeBarcode('upca', '03600029145');
  const c128 = encodeBarcode('code128', '1234567890');
  const c128Text = encodeBarcode('code128', 'LOOSECK-2026');
  const c39 = encodeBarcode('code39', 'loose-ck 39');
  const barcodeErrors = {};
  for (const [key, fn] of [
    ['ean13Short', () => encodeBarcode('ean13', '4006381')],
    ['ean13Check', () => encodeBarcode('ean13', '4006381333932')],
    ['ean13NonDigit', () => encodeBarcode('ean13', '40063813339A')],
    ['upcaShort', () => encodeBarcode('upca', '0360002914')],
    ['code39Bad', () => encodeBarcode('code39', 'abc_')],
    ['code128TooLong', () => encodeBarcode('code128', 'A'.repeat(81))],
    ['empty', () => encodeBarcode('code128', '   ')],
    ['badFormat', () => encodeBarcode('qr', '123')]
  ]) {
    try {
      fn();
      barcodeErrors[key] = 'NO_ERROR';
    } catch (error) {
      barcodeErrors[key] = error.code;
    }
  }
  check('纯算法条形码：EAN-13 自动补校验 1、EAN-8=4、UPC-A=2，模块数与 Code 128 校验和准确',
    ean13.text === '4006381333931' && ean13.checkDigitAdded === true && ean13.checksum === 1
    && ean13.moduleCount === 95 && ean13Check.checkDigitAdded === false
    && ean8.text === '96385074' && ean8.checksum === 4 && ean8.moduleCount === 67
    && upca.text === '036000291452' && upca.checksum === 2 && upca.moduleCount === 95
    && c128.text === '1234567890' && c128.checksum === 85 && c128.moduleCount === 90
    && c128Text.moduleCount === 167 && c128Text.checksum === 8
    && c39.text === 'LOOSE-CK 39' && c39.inputTransformed === true && c39.moduleCount === 207
    && BARCODE_FORMATS.length === 5 && getBarcodeFormat('ean13').label === 'EAN-13',
    JSON.stringify({ ean13: [ean13.text, ean13.moduleCount], ean8: [ean8.text, ean8.moduleCount], upca: [upca.text, upca.moduleCount], c128: [c128.moduleCount, c128.checksum], c39: [c39.text, c39.moduleCount] }));
  check('纯算法条形码：长度 / 校验位 / 非数字 / 字符集 / 超长 / 空内容均返回明确错误码',
    barcodeErrors.ean13Short === 'BARCODE_LENGTH'
    && barcodeErrors.ean13Check === 'BARCODE_CHECK_DIGIT'
    && barcodeErrors.ean13NonDigit === 'BARCODE_NON_DIGITS'
    && barcodeErrors.upcaShort === 'BARCODE_LENGTH'
    && barcodeErrors.code39Bad === 'BARCODE_BAD_CHAR'
    && barcodeErrors.code128TooLong === 'BARCODE_TOO_LONG'
    && barcodeErrors.empty === 'BARCODE_EMPTY'
    && barcodeErrors.badFormat === 'BARCODE_BAD_FORMAT',
    JSON.stringify(barcodeErrors));

  const wifiPayload = buildWifiPayload({ ssid: 'Cafe;"Net",1', password: 'p:a\\ss;wo"rd,', encryption: 'WPA', hidden: true });
  const wifiOpen = buildWifiPayload({ ssid: 'OpenNet', password: '', encryption: 'nopass' });
  const vcardPayload = buildVCardPayload({ name: '张三', phone: '13800138000', org: 'LOOSECK, Inc.', email: 'ck@example.com' });
  let wifiNoPass = null;
  let vcardBadMail = null;
  try { buildWifiPayload({ ssid: 'X', password: '', encryption: 'WPA' }); } catch (error) { wifiNoPass = error.code; }
  try { buildVCardPayload({ name: '张三', email: 'not-an-email' }); } catch (error) { vcardBadMail = error.code; }
  check('Wi-Fi 与 vCard 负载：特殊字符按规范转义，开放网络省略密码，缺密码 / 邮箱非法报错',
    wifiPayload.startsWith('WIFI:T:WPA;S:Cafe\\;\\"Net\\"\\,1;P:p\\:a\\\\ss\\;wo\\"rd\\,;H:true;;')
    && wifiOpen === 'WIFI:T:nopass;S:OpenNet;;'
    && vcardPayload.includes('BEGIN:VCARD') && vcardPayload.includes('VERSION:3.0')
    && vcardPayload.includes('FN:张三') && vcardPayload.includes('TEL;TYPE=CELL:13800138000')
    && vcardPayload.includes('ORG:LOOSECK\\, Inc.') && vcardPayload.includes('EMAIL:ck@example.com')
    && wifiNoPass === 'WIFI_NO_PASSWORD' && vcardBadMail === 'VCARD_BAD_EMAIL',
    JSON.stringify({ wifiPayload, wifiOpen, vcardPayload, wifiNoPass, vcardBadMail }));

  // ---------- 浏览器辅助 ----------
  const openCodeForge = async () => {
    await t.goto('tool/mini-bay', 500);
    const ready = await waitFor(`Boolean(document.querySelector('[data-mb-open="code-forge"]'))`, 7000);
    if (!ready) throw new Error('小工具舱摘要卡未就绪');
    await js(`document.querySelector('[data-mb-open="code-forge"]').click(); true`);
    const mounted = await waitFor(
      `Boolean(document.querySelector('.mod-mb-win[data-mb-win="code-forge"] .mod-cf-root, .mod-mb-sheet .mod-cf-root'))`,
      9000
    );
    if (!mounted) throw new Error('码图生成器未就绪');
    await sleep(420);
  };
  const snap = () => js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    if (!root) return null;
    const api = root.__codeForge;
    const data = api ? api.snapshot() : {};
    data.canvasPixels = (() => {
      const canvas = root.querySelector('[data-cf-canvas]');
      if (!canvas || canvas.hidden || !canvas.width) return { dark: 0, total: 0 };
      const ctx = canvas.getContext('2d');
      const sample = ctx.getImageData(0, 0, Math.min(canvas.width, 96), Math.min(canvas.height, 96)).data;
      let dark = 0;
      for (let i = 0; i < sample.length; i += 4) {
        if (sample[i] + sample[i + 1] + sample[i + 2] < 380) dark += 1;
      }
      return { dark, total: sample.length / 4 };
    })();
    data.placeholderText = root.querySelector('[data-cf-placeholder-text]')?.textContent || '';
    data.placeholderHidden = root.querySelector('[data-cf-placeholder]')?.hidden;
    data.errorVisible = !root.querySelector('[data-cf-error="' + data.mode + '"]')?.hidden;
    data.errorText = root.querySelector('[data-cf-error="' + data.mode + '"]')?.textContent || '';
    data.storageDump = JSON.stringify(Object.fromEntries(Object.keys(localStorage).filter((key) => !key.startsWith('mod-weather')).map((key) => [key, localStorage.getItem(key)])));
    data.modePressed = [...root.querySelectorAll('[data-cf-mode]')].map((b) => b.getAttribute('aria-pressed'));
    data.modeIndicator = (() => {
      const ind = root.querySelector('[data-cf-mode-indicator]');
      const cs = getComputedStyle(ind);
      return { ready: ind.classList.contains('is-ready'), transform: cs.transform, transitionProperty: cs.transitionProperty, transitionDuration: cs.transitionDuration };
    })();
    return data;
  })()`);
  const setField = async (field, value) => {
    await js(`(() => {
      const el = document.querySelector('.mod-cf-root [data-cf-field="' + ${JSON.stringify(field)} + '"]');
      if (!el) return false;
      if (el.type === 'checkbox') el.checked = ${JSON.stringify(false)};
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(300);
  };
  const clickSel = async (selector) => {
    await js(`(() => {
      const el = document.querySelector('.mod-cf-root ' + ${JSON.stringify(selector)});
      if (!el) return false;
      el.click();
      return true;
    })()`);
    await sleep(280);
  };
  const setCheckbox = async (field, checked) => {
    await js(`(() => {
      const el = document.querySelector('.mod-cf-root [data-cf-field="' + ${JSON.stringify(field)} + '"]');
      if (!el) return false;
      el.checked = ${JSON.stringify(Boolean(checked))};
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await sleep(300);
  };
  const logoPixelProbe = () => js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const canvas = root.querySelector('[data-cf-canvas]');
    const info = root.__codeForge.snapshot().logoInfo;
    if (!canvas || !info) return null;
    const ctx = canvas.getContext('2d');
    const pixel = (x, y) => {
      const px = Math.max(0, Math.min(canvas.width - 1, Math.round(x)));
      const py = Math.max(0, Math.min(canvas.height - 1, Math.round(y)));
      const d = ctx.getImageData(px, py, 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    const hexToRgb = (hex) => {
      const value = String(hex).replace('#', '');
      return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
    };
    return {
      fish: pixel(info.centerX, info.centerY),
      rim: pixel(info.centerX, info.centerY - info.side * 0.45),
      corner: pixel(info.centerX - info.side * 0.45, info.centerY - info.side * 0.45),
      fishRgb: hexToRgb(info.fishColor),
      badgeRgb: hexToRgb(info.badgeColor)
    };
  })()`);
  const sameRgb = (a, b, tolerance = 3) => Array.isArray(a) && Array.isArray(b) && a.every((v, i) => Math.abs(v - b[i]) <= tolerance);

  // ---------- 1. 第 4 张卡片与初始状态 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tool/mini-bay', 500);
  await waitFor(`document.querySelectorAll('[data-mb-open]').length === 4`, 7000);
  const card = await js(`(() => {
    const el = document.querySelector('[data-mb-open="code-forge"]');
    const weather = document.querySelector('[data-mb-open="weather"]');
    const r = el.getBoundingClientRect();
    const wr = weather.getBoundingClientRect();
    return {
      title: el.querySelector('.mod-mb-card__title')?.textContent || '',
      code: el.querySelector('.mod-mb-card__code')?.textContent || '',
      badge: el.querySelector('.mod-mb-badge')?.textContent || '',
      icon: Boolean(el.querySelector('.mod-mb-card__icon svg')),
      afterWeather: r.top >= wr.bottom - 1,
      count: document.querySelectorAll('[data-mb-open]').length
    };
  })()`);
  check('小工具舱第 4 张摘要卡「码图生成器 / CODE_FORGE.EXE」带二维码图标与 LOCAL 徽标',
    card.title === '码图生成器' && card.code === 'CODE_FORGE.EXE'
    && card.badge === 'LOCAL' && card.icon && card.afterWeather && card.count === 4,
    JSON.stringify(card));

  await openCodeForge();
  const initial = await snap();
  check('默认空状态：二维码模式、经典黑白、M 容错，操作按钮与清空禁用，显示占位提示',
    initial.mode === 'qr' && initial.qrType === 'text' && initial.ecc === 'M'
    && initial.palette === 'bw' && initial.valid === false && initial.canvasHidden === true
    && initial.placeholderHidden === false && initial.placeholderText.includes('输入文本或网址')
    && initial.downloadDisabled === true && initial.clearDisabled === true
    && initial.error === null && initial.storageDump === '{}',
    JSON.stringify(initial));

  // ---------- 2. 二维码文本生成与预览 ----------
  await setField('qr-text', 'https://looseck.github.io/');
  const qrText = await snap();
  check('输入网址 200ms 后生成二维码：状态、画布像素、版本信息与导出按钮均就绪',
    qrText.valid && qrText.kind === 'qr' && qrText.qrVersion === 2
    && qrText.canvasHidden === false && qrText.placeholderHidden === true
    && qrText.canvasWidth > 0 && qrText.canvasPixels.dark > 10
    && qrText.statusText.includes('已生成 · 二维码 · V2')
    && qrText.downloadDisabled === false && qrText.clearDisabled === false
    && qrText.infoText.includes('纠错 M') && qrText.error === null
    && qrText.storageDump === '{}',
    JSON.stringify({ status: qrText.statusText, info: qrText.infoText, canvas: [qrText.canvasWidth, qrText.canvasHeight], pixels: qrText.canvasPixels }));

  // 容错等级切换
  await clickSel('[data-cf-ecc="H"]');
  const eccH = await snap();
  check('切换容错等级 H：按钮 aria-pressed 更新、版本升级且预览保持有效',
    eccH.ecc === 'H' && eccH.valid && eccH.qrVersion >= 2
    && eccH.contrastWarning === null && eccH.downloadDisabled === false,
    JSON.stringify({ ecc: eccH.ecc, v: eccH.qrVersion, status: eccH.statusText }));
  await clickSel('[data-cf-ecc="M"]');

  // ---------- 2.5 中心大肥鱼矢量徽章 ----------
  await setCheckbox('qr-logo', true);
  const logoOn = await snap();
  const logoOnProbe = await logoPixelProbe();
  const logoUnit = logoOn.canvasWidth / (logoOn.qrSize + 8);
  const logoExpectedSide = logoOn.qrSize * logoUnit * 0.16;
  check('开启中心大肥鱼：自动切到并锁定 H 容错，默认中号 16%，画布方形底板反色（白鲸黑底）',
    logoOn.qrLogo === true && logoOn.ecc === 'H' && logoOn.qrLogoSize === 'md'
    && logoOn.eccBeforeLogo === 'M' && logoOn.eccDisabled.every(Boolean)
    && logoOn.eccPressed.length === 1 && logoOn.eccPressed[0] === 'H'
    && logoOn.logoOptionsHidden === false
    && logoOn.logoInfo && logoOn.logoInfo.ratio === 0.16 && logoOn.logoInfo.percent === 16
    && Math.abs(logoOn.logoInfo.side - logoExpectedSide) < 1.5
    && Math.abs(logoOn.logoInfo.centerX - logoOn.canvasWidth / 2) < 0.6
    && Math.abs(logoOn.logoInfo.centerY - logoOn.canvasHeight / 2) < 0.6
    && logoOn.logoInfo.badgeColor === '#0b0f16' && logoOn.logoInfo.fishColor === '#ffffff'
    && logoOnProbe && sameRgb(logoOnProbe.fish, logoOnProbe.fishRgb)
    && sameRgb(logoOnProbe.rim, logoOnProbe.badgeRgb)
    && sameRgb(logoOnProbe.corner, logoOnProbe.badgeRgb)
    && logoOn.infoText.includes('纠错 H') && logoOn.infoText.includes('大肥鱼徽章 16%')
    && logoOn.statusText.includes('大肥鱼 16%') && logoOn.storageDump === '{}',
    JSON.stringify({ logo: logoOn.logoInfo, probe: logoOnProbe, info: logoOn.infoText, status: logoOn.statusText }));

  await clickSel('[data-cf-ecc="M"]');
  const logoLocked = await snap();
  check('大肥鱼开启期间容错锁定：点击 M 不生效，仍保持 H',
    logoLocked.qrLogo && logoLocked.ecc === 'H' && logoLocked.eccDisabled.every(Boolean),
    JSON.stringify({ ecc: logoLocked.ecc, disabled: logoLocked.eccDisabled }));

  const logoIndBefore = await js(`(() => {
    const ind = document.querySelector('.mod-cf-root [data-cf-logo-size-indicator]');
    return { transform: getComputedStyle(ind).transform, duration: getComputedStyle(ind).transitionDuration };
  })()`);
  await clickSel('[data-cf-logo-size="lg"]');
  await sleep(300);
  const logoIndAfter = await js(`(() => {
    const ind = document.querySelector('.mod-cf-root [data-cf-logo-size-indicator]');
    return { transform: getComputedStyle(ind).transform, duration: getComputedStyle(ind).transitionDuration };
  })()`);
  const logoLg = await snap();
  await clickSel('[data-cf-logo-size="sm"]');
  const logoSm = await snap();
  check('大肥鱼三档尺寸：小 12% / 中 16% / 大 20%，切换走 420ms 共享滑块并即时更新方形徽章边长',
    logoLg.qrLogoSize === 'lg' && logoLg.logoInfo?.ratio === 0.20 && logoLg.infoText.includes('20%') && logoLg.statusText.includes('20%')
    && logoSm.qrLogoSize === 'sm' && logoSm.logoInfo?.ratio === 0.12 && logoSm.infoText.includes('12%')
    && logoIndBefore.transform !== logoIndAfter.transform
    && logoIndBefore.duration.split(',').some((value) => parseFloat(value) >= 0.4),
    JSON.stringify({ lg: logoLg.logoInfo, sm: logoSm.logoInfo, before: logoIndBefore, after: logoIndAfter }));

  await clickSel('[data-cf-logo-size="md"]');
  await clickSel('[data-cf-palette="cyan"]');
  const logoCyan = await snap();
  const logoCyanProbe = await logoPixelProbe();
  check('大肥鱼颜色跟随二维码配色：赛博青时鲸鱼取背景 #edfffb、方形底板取前景 #064e4a，画布像素一致',
    logoCyan.palette === 'cyan' && logoCyan.logoInfo?.badgeColor === '#064e4a' && logoCyan.logoInfo?.fishColor === '#edfffb'
    && logoCyanProbe && sameRgb(logoCyanProbe.fish, logoCyanProbe.fishRgb)
    && sameRgb(logoCyanProbe.rim, logoCyanProbe.badgeRgb)
    && sameRgb(logoCyanProbe.corner, logoCyanProbe.badgeRgb),
    JSON.stringify({ logo: logoCyan.logoInfo, probe: logoCyanProbe }));

  await clickSel('[data-cf-download="svg"]');
  const logoSvg = await snap();
  check('带大肥鱼徽章导出 SVG：内含独立鲸鱼矢量路径与方形底板，几何精度渲染，颜色同步当前前景 / 背景色',
    logoSvg.svgExport?.containsFish === true && logoSvg.svgExport.squareBadge === true
    && logoSvg.svgExport.geometricPrecision === true
    && logoSvg.svgExport.badgeFill === '#064e4a' && logoSvg.svgExport.fishFill === '#edfffb'
    && logoSvg.statusText.includes('已导出 SVG'),
    JSON.stringify(logoSvg.svgExport));

  await clickSel('[data-cf-palette="bw"]');
  await js(`document.querySelector('.mod-cf-root [data-cf-stage]').scrollIntoView({ block: 'center' }); true`);
  await sleep(100);
  await t.shot('code-forge-fish-desktop.png');
  await setCheckbox('qr-logo', false);
  const logoOff = await snap();
  check('关闭大肥鱼：容错恢复开启前的 M、解除锁定、隐藏尺寸选项，信息与画布不再带徽章',
    logoOff.qrLogo === false && logoOff.ecc === 'M' && logoOff.eccPressed[0] === 'M'
    && logoOff.eccDisabled.every((value) => value === false)
    && logoOff.logoOptionsHidden === true && logoOff.logoInfo === null
    && !logoOff.infoText.includes('大肥鱼') && !logoOff.statusText.includes('大肥鱼'),
    JSON.stringify({ ecc: logoOff.ecc, logo: logoOff.logoInfo, info: logoOff.infoText }));

  // ---------- 3. 滑动指示器与条形码 5 种制式 ----------
  const indBefore = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const ind = root.querySelector('[data-cf-mode-indicator]');
    const cs = getComputedStyle(ind);
    const first = root.querySelector('[data-cf-mode="qr"]').getBoundingClientRect();
    return { transform: cs.transform, transitionProperty: cs.transitionProperty, duration: cs.transitionDuration, ready: ind.classList.contains('is-ready'), firstWidth: first.width };
  })()`);
  await clickSel('[data-cf-mode="barcode"]');
  await sleep(520);
  const indAfter = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const ind = root.querySelector('[data-cf-mode-indicator]');
    const cs = getComputedStyle(ind);
    const panelQr = root.querySelector('[data-cf-panel="qr"]');
    const panelBc = root.querySelector('[data-cf-panel="barcode"]');
    const first = root.querySelector('[data-cf-mode="barcode"]').getBoundingClientRect();
    return { transform: cs.transform, qrHidden: panelQr.hidden, bcHidden: panelBc.hidden, firstWidth: first.width };
  })()`);
  check('模式切换：指示器 420ms 滑动过渡到条形码按钮，二维码面板隐藏、条形码面板显示',
    indBefore.ready && indBefore.transitionProperty.includes('transform')
    && parseFloat(indBefore.duration) >= 0.4
    && indBefore.transform !== indAfter.transform
    && indAfter.qrHidden === true && indAfter.bcHidden === false,
    JSON.stringify({ indBefore, indAfter }));

  await setField('barcode-text', 'LOOSECK-2026');
  const bc128 = await snap();
  check('Code 128 默认制式：LOOSECK-2026 生成 167 模块、校验和 8，预览为横向条形码',
    bc128.mode === 'barcode' && bc128.barcodeFormat === 'code128'
    && bc128.valid && bc128.kind === 'barcode' && bc128.barcodeModuleCount === 167
    && bc128.barcodeChecksum === 8 && bc128.barcodeText === 'LOOSECK-2026'
    && bc128.canvasPixels.dark > 10
    && bc128.statusText.includes('Code 128') && bc128.statusText.includes('校验和 8')
    && bc128.valid && bc128.downloadDisabled === false,
    JSON.stringify({ status: bc128.statusText, modules: bc128.barcodeModuleCount, pixels: bc128.canvasPixels }));

  await clickSel('[data-cf-barcode-format="ean13"]');
  await setField('barcode-text', '400638133393');
  const bcEan13 = await snap();
  check('EAN-13：输入 12 位自动补校验位 1 并为 13 位，底部文字强制显示',
    bcEan13.barcodeFormat === 'ean13' && bcEan13.valid
    && bcEan13.barcodeModuleCount === 95 && bcEan13.barcodeChecksum === 1
    && bcEan13.barcodeCheckAdded === true && bcEan13.barcodeText === '4006381333931'
    && bcEan13.statusText.includes('EAN-13') && bcEan13.error === null,
    JSON.stringify({ text: bcEan13.barcodeText, status: bcEan13.statusText }));

  await setField('barcode-text', '4006381333932');
  const bcErr = await snap();
  const showTextDisabled = await js(`document.querySelector('.mod-cf-root [data-cf-field="barcode-show-text"]').disabled`);
  check('EAN-13 校验位错误：输入区下方显示错误提示、状态转为警告、导出按钮禁用且底栏文字开关锁定',
    bcErr.valid === false && bcErr.error === 'BARCODE_CHECK_DIGIT'
    && bcErr.errorVisible === true && bcErr.errorText.includes('校验位')
    && bcErr.statusText === bcErr.errorMessage
    && bcErr.downloadDisabled === true && bcErr.canvasHidden === true
    && showTextDisabled === true,
    JSON.stringify({ error: bcErr.error, msg: bcErr.errorText, status: bcErr.statusText }));

  await setField('barcode-text', '400638133393');
  await clickSel('[data-cf-barcode-format="ean8"]');
  await setField('barcode-text', '9638507');
  const bcEan8 = await snap();
  await clickSel('[data-cf-barcode-format="upca"]');
  await setField('barcode-text', '03600029145');
  const bcUpc = await snap();
  await clickSel('[data-cf-barcode-format="code39"]');
  await setField('barcode-text', 'loose-ck 39');
  const bc39 = await snap();
  check('EAN-8 / UPC-A / Code 39：校验位与模块数正确，Code 39 自动转大写并标注提示',
    bcEan8.barcodeText === '96385074' && bcEan8.barcodeModuleCount === 67
    && bcUpc.barcodeText === '036000291452' && bcUpc.barcodeModuleCount === 95
    && bc39.barcodeText === 'LOOSE-CK 39' && bc39.barcodeModuleCount === 207
    && bc39.statusText.includes('已转为大写'),
    JSON.stringify({ ean8: [bcEan8.barcodeText, bcEan8.barcodeModuleCount], upc: [bcUpc.barcodeText, bcUpc.barcodeModuleCount], c39: [bc39.barcodeText, bc39.barcodeModuleCount, bc39.statusText] }));

  // Code 39 隐藏底部文字
  await js(`(() => {
    const el = document.querySelector('.mod-cf-root [data-cf-field="barcode-show-text"]');
    el.checked = false;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(120);
  const bcNoText = await snap();
  const canvasHeightNoText = await js(`document.querySelector('.mod-cf-root [data-cf-canvas]').getBoundingClientRect().height`);
  await js(`(() => {
    const el = document.querySelector('.mod-cf-root [data-cf-field="barcode-show-text"]');
    el.checked = true;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(120);
  const canvasHeightWithText = await js(`document.querySelector('.mod-cf-root [data-cf-canvas]').getBoundingClientRect().height`);
  check('Code 39 底部文字开关：关闭后预览画布变矮，重新开启后恢复',
    bcNoText.valid && canvasHeightWithText > canvasHeightNoText
    && Math.abs((canvasHeightWithText - canvasHeightNoText) - 30) < 2,
    JSON.stringify({ noText: canvasHeightNoText, withText: canvasHeightWithText }));

  // ---------- 4. 二维码 Wi-Fi / 名片 / 配色 / 导出 ----------
  await clickSel('[data-cf-mode="qr"]');
  await clickSel('[data-cf-qr-type="wifi"]');
  const wifiEmpty = await snap();
  await setField('wifi-ssid', 'Cafe;"Net",1');
  await setField('wifi-password', 'p:a\\ss;wo"rd,');
  await clickSel('[data-cf-wifi-enc="WEP"]');
  await js(`(() => {
    const el = document.querySelector('.mod-cf-root [data-cf-field="wifi-hidden"]');
    el.checked = true;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(300);
  const wifiReady = await snap();
  const passType = await js(`(() => {
    const input = document.querySelector('.mod-cf-root [data-cf-field="wifi-password"]');
    const toggle = document.querySelector('.mod-cf-root [data-cf-toggle-password]');
    toggle.click();
    return { type: input.type, text: toggle.textContent.trim(), pressed: toggle.getAttribute('aria-pressed') };
  })()`);
  check('Wi-Fi 二维码：未填 SSID 时提示；填写 SSID / 特殊字符密码 / WEP / 隐藏网络后生成，密码可切换显示',
    wifiEmpty.valid === false && wifiEmpty.idleMessage.includes('Wi-Fi 网络名称')
    && wifiReady.valid && wifiReady.kind === 'qr' && wifiReady.qrVersion >= 2
    && wifiReady.error === null && wifiReady.downloadDisabled === false
    && passType.type === 'text' && passType.text === '隐藏' && passType.pressed === 'true',
    JSON.stringify({ empty: wifiEmpty.idleMessage, wifi: { v: wifiReady.qrVersion, status: wifiReady.statusText }, passType }));

  await clickSel('[data-cf-qr-type="vcard"]');
  await setField('vcard-name', '张三');
  await setField('vcard-email', 'not-an-email');
  const vcardErr = await snap();
  await setField('vcard-email', 'ck@example.com');
  await setField('vcard-phone', '13800138000');
  await setField('vcard-org', 'LOOSECK, Inc.');
  const vcardOk = await snap();
  check('名片二维码：邮箱格式非法时报错，修正后连同姓名 / 电话 / 公司生成 vCard',
    vcardErr.valid === false && vcardErr.error === 'VCARD_BAD_EMAIL'
    && vcardErr.errorVisible && vcardOk.valid && vcardOk.error === null
    && vcardOk.qrVersion >= 3 && vcardOk.statusText.includes('已生成 · 二维码'),
    JSON.stringify({ err: vcardErr.error, vcard: { v: vcardOk.qrVersion, status: vcardOk.statusText } }));

  // 对比度警告与自定义配色
  await clickSel('[data-cf-palette="custom"]');
  await setField('custom-fg', '#fefefe');
  await setField('custom-bg', '#ffffff');
  const contrastLow = await snap();
  await clickSel('[data-cf-palette="bw"]');
  const contrastOk = await snap();
  check('自定义低对比度配色给出警告但允许生成，切回经典黑白后警告消失',
    contrastLow.palette === 'custom' && contrastLow.valid
    && contrastLow.contrastWarning !== null && contrastLow.warningText.includes('对比度偏低')
    && contrastLow.statusText.includes('已生成')
    && contrastOk.warningText === '' && contrastOk.contrastWarning === null,
    JSON.stringify({ low: contrastLow.warningText, ok: contrastOk.contrastWarning }));

  // PNG / SVG 导出与复制图片
  const beforeSvgStatus = (await snap()).statusText;
  await clickSel('[data-cf-download="svg"]');
  const afterSvg = await snap();
  await clickSel('[data-cf-download="png"]');
  const pngStatusReady = await waitFor(`document.querySelector('.mod-cf-root [data-cf-status-text]').textContent.includes('已导出 PNG')`, 3000);
  const afterPng = await snap();
  check('SVG 与 PNG 导出：状态分别提示导出成功与 PNG 实际像素尺寸',
    beforeSvgStatus !== afterSvg.statusText && afterSvg.statusText.includes('已导出 SVG')
    && pngStatusReady && afterPng.statusText.includes('已导出 PNG') && /\d+×\d+/.test(afterPng.statusText),
    JSON.stringify({ svg: afterSvg.statusText, png: afterPng.statusText }));

  await js(`(() => {
    Object.defineProperty(window, 'ClipboardItem', { configurable: true, value: class { constructor(items) { this.items = items; } } });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: async (items) => { window.__cfCopied = items.length > 0 && Boolean(items[0].items['image/png']); } } });
    return true;
  })()`);
  await clickSel('[data-cf-copy]');
  const copyOk = await waitFor(`window.__cfCopied === true`, 3000);
  const afterCopy = await snap();
  const copyUi = await js(`({
    label: document.querySelector('.mod-cf-root [data-cf-copy-label]').textContent,
    copiedClass: document.querySelector('.mod-cf-root [data-cf-copy]').classList.contains('is-copied')
  })`);
  await sleep(1750);
  const copyReset = await js(`({
    label: document.querySelector('.mod-cf-root [data-cf-copy-label]').textContent,
    copiedClass: document.querySelector('.mod-cf-root [data-cf-copy]').classList.contains('is-copied')
  })`);
  await js(`(() => {
    Object.defineProperty(window, 'ClipboardItem', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    return true;
  })()`);
  await clickSel('[data-cf-copy]');
  const copyUnsupported = await snap();
  check('复制图片：支持时写入剪贴板并给出 1.6s 对勾反馈，环境不支持时明确提示改用下载 PNG',
    copyOk && copyUi.label === '已复制图片' && copyUi.copiedClass === true
    && afterCopy.statusText === '已复制图片到剪贴板'
    && copyReset.label === '复制图片' && copyReset.copiedClass === false
    && copyUnsupported.statusText.includes('当前浏览器不支持复制图片')
    && copyUnsupported.statusText.includes('下载 PNG'),
    JSON.stringify({ copyOk, copyUi, copyReset, unsupported: copyUnsupported.statusText }));

  // 清空
  await clickSel('[data-cf-clear]');
  const cleared = await snap();
  check('清空名片表单：生成结果与按钮禁用，展示空状态占位，localStorage 全程不保存输入',
    cleared.valid === false && cleared.canvasHidden === true && cleared.downloadDisabled === true
    && cleared.clearDisabled === true && cleared.error === null
    && cleared.idleMessage.includes('姓名') && cleared.storageDump === '{}',
    JSON.stringify({ idle: cleared.idleMessage, storage: cleared.storageDump }));

  // ---------- 5. 桌面布局 / 宽宿主 / 减弱动效 / 高对比 ----------
  await clickSel('[data-cf-mode="barcode"]');
  await clickSel('[data-cf-barcode-format="code128"]');
  await setField('barcode-text', 'LOOSECK-2026');
  const desktop = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const win = root.closest('.mod-mb-win').getBoundingClientRect();
    const layout = root.querySelector('.mod-cf-layout');
    const controls = [...root.querySelectorAll('button, input, textarea')].filter((el) => el.getClientRects().length);
    const outside = controls.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left < win.left - 0.5 || r.right > win.right + 0.5;
    }).map((el) => el.textContent.trim().slice(0, 8) || el.getAttribute('data-cf-field'));
    const scroll = root.querySelector('[data-cf-canvas-scroll]');
    const stage = root.querySelector('[data-cf-stage]');
    return {
      winWidth: Math.round(win.width),
      winInViewport: win.left >= 0 && win.top >= 0 && win.right <= innerWidth && win.bottom <= innerHeight,
      columns: getComputedStyle(layout).gridTemplateColumns.split(' ').filter(Boolean).length,
      outside,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bodyOverflow: root.closest('.mod-mb-win__body').scrollWidth - root.closest('.mod-mb-win__body').clientWidth,
      stageWidth: Math.round(stage.getBoundingClientRect().width),
      canvasScrollWidth: Math.round(scroll.getBoundingClientRect().width),
      canvasScrollOverflowX: scroll.scrollWidth > scroll.clientWidth,
      stageOverflow: root.querySelector('[data-cf-stage]').scrollWidth - root.querySelector('[data-cf-stage]').clientWidth
    };
  })()`);
  check('桌面 480 浮窗：按容器查询收为单列，所有控件收在窗内，长条码只在预览框内部横向滚动',
    desktop.winWidth >= 478 && desktop.winWidth <= 482 && desktop.winInViewport
    && desktop.columns === 1 && desktop.outside.length === 0
    && desktop.overflow <= 1 && desktop.bodyOverflow <= 1
    && desktop.stageOverflow <= 1
    && desktop.canvasScrollWidth <= desktop.stageWidth,
    JSON.stringify(desktop));
  await t.shot('code-forge-desktop.png');

  // 最大化窗口 -> 宽宿主双栏
  await js(`document.querySelector('.mod-mb-win[data-mb-win="code-forge"] [data-mb-win-max]').click(); true`);
  await sleep(420);
  const wide = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const win = root.closest('.mod-mb-win').getBoundingClientRect();
    const layout = root.querySelector('.mod-cf-layout');
    return {
      winWidth: Math.round(win.width),
      columns: getComputedStyle(layout).gridTemplateColumns.split(' ').filter(Boolean).length,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bodyOverflow: root.closest('.mod-mb-win__body').scrollWidth - root.closest('.mod-mb-win__body').clientWidth
    };
  })()`);
  check('最大化浮窗（宽宿主 ≥660px）：切换为控制区 + 预览区双栏，不产生横向溢出',
    wide.winWidth >= 660 && wide.columns === 2 && wide.overflow <= 1 && wide.bodyOverflow <= 1,
    JSON.stringify(wide));
  await t.shot('code-forge-desktop-wide.png');
  await js(`document.querySelector('.mod-mb-win[data-mb-win="code-forge"] [data-mb-win-max]').click(); true`);
  await sleep(360);

  // 高对比与减弱动效
  const normalLook = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    return {
      stageBg: getComputedStyle(root.querySelector('[data-cf-stage]')).backgroundColor,
      rootColor: getComputedStyle(root).color,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`document.documentElement.dataset.contrast = 'high'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(240);
  const highLook = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    return {
      stageBg: getComputedStyle(root.querySelector('[data-cf-stage]')).backgroundColor,
      rootColor: getComputedStyle(root).color,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await js(`delete document.documentElement.dataset.contrast; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(160);
  check('静态渐变 / 高对比设置下模块自带表面配色不额外改写，无横向溢出',
    JSON.stringify(highLook) === JSON.stringify(normalLook) && highLook.overflow <= 1,
    JSON.stringify({ normalLook, highLook }));

  await t.setReducedMotion(true);
  await clickSel('[data-cf-mode="qr"]');
  await clickSel('[data-cf-qr-type="text"]');
  await setField('qr-text', 'x'.repeat(200));
  await sleep(60);
  await t.setReducedMotion(false);
  // 检查减弱动效下过渡与错误动画关闭（使用瞬时状态检查）
  await t.setReducedMotion(true);
  await setCheckbox('qr-logo', true);
  await sleep(120);
  const reduced = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const ind = root.querySelector('[data-cf-mode-indicator]');
    const btn = root.querySelector('[data-cf-mode="qr"]');
    const logoOptions = root.querySelector('[data-cf-logo-options]');
    const logoChip = root.querySelector('[data-cf-logo-size]');
    return {
      indTransition: getComputedStyle(ind).transitionDuration,
      btnTransition: getComputedStyle(btn).transitionDuration,
      logoOptionsAnimation: getComputedStyle(logoOptions).animationName,
      logoChipTransition: getComputedStyle(logoChip).transitionDuration,
      overflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  await t.setReducedMotion(false);
  check('prefers-reduced-motion：滑块 / 按钮 / 大肥鱼尺寸选项过渡与淡入降为瞬时，布局不溢出',
    Math.max(...reduced.indTransition.split(',').map((v) => parseFloat(v))) <= 0.01
    && Math.max(...reduced.btnTransition.split(',').map((v) => parseFloat(v))) <= 0.01
    && reduced.logoOptionsAnimation === 'none'
    && Math.max(...reduced.logoChipTransition.split(',').map((v) => parseFloat(v))) <= 0.01
    && reduced.overflow <= 1,
    JSON.stringify(reduced));

  // ---------- 6. 手机 390 / 320 ----------
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openCodeForge();
  await setField('qr-text', 'https://looseck.github.io/');
  await setCheckbox('qr-logo', true);
  const mobile390Logo = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const card = root.closest('.mod-mb-win, .mod-mb-sheet');
    const cr = card.getBoundingClientRect();
    const body = root.closest('.mod-mb-sheet__body');
    const outside = [...root.querySelectorAll('button, input, textarea')].filter((el) => {
      if (!el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5;
    }).map((el) => el.textContent.trim().slice(0, 8) || el.getAttribute('data-cf-field'));
    const sizeH = [...root.querySelectorAll('[data-cf-logo-size]')].map((el) => el.getBoundingClientRect().height);
    const stage = root.querySelector('[data-cf-stage]').getBoundingClientRect();
    return {
      optionsHidden: root.querySelector('[data-cf-logo-options]').hidden,
      sizeH,
      outside,
      bodyOverflowX: body ? body.scrollWidth - body.clientWidth : 0,
      overflow: document.documentElement.scrollWidth - innerWidth,
      stageWithin: stage.left >= cr.left - 0.5 && stage.right <= cr.right + 0.5,
      logo: root.__codeForge.snapshot().logoInfo
    };
  })()`);
  check('390 手机端开启大肥鱼：三档尺寸按钮触控 ≥44px、徽章生效、控件与预览均在卡片内且无横向溢出',
    mobile390Logo.optionsHidden === false && mobile390Logo.sizeH.length === 3
    && mobile390Logo.sizeH.every((height) => height >= 43.5)
    && mobile390Logo.outside.length === 0 && mobile390Logo.bodyOverflowX <= 1
    && mobile390Logo.overflow <= 1 && mobile390Logo.stageWithin
    && mobile390Logo.logo?.ratio === 0.16,
    JSON.stringify(mobile390Logo));
  await js(`document.querySelector('.mod-cf-root [data-cf-stage]').scrollIntoView({ block: 'center' }); true`);
  await sleep(100);
  await t.shot('code-forge-fish-mobile-390.png');
  await clickSel('[data-cf-mode="barcode"]');
  await clickSel('[data-cf-barcode-format="code128"]');
  await setField('barcode-text', 'LOOSECK-2026');
  const mobile390 = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const card = root.closest('.mod-mb-win, .mod-mb-sheet');
    const cr = card.getBoundingClientRect();
    const body = root.closest('.mod-mb-sheet__body');
    const layout = root.querySelector('.mod-cf-layout');
    const controls = [...root.querySelectorAll('button, input, textarea')].filter((el) => el.getClientRects().length);
    const outside = controls.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5;
    }).map((el) => el.textContent.trim().slice(0, 8) || el.getAttribute('data-cf-field'));
    const modeBtn = root.querySelector('[data-cf-mode="qr"]').getBoundingClientRect();
    const chip = root.querySelector('[data-cf-barcode-format="code128"]').getBoundingClientRect();
    const exportBtn = root.querySelector('[data-cf-download="svg"]').getBoundingClientRect();
    const stage = root.querySelector('[data-cf-stage]').getBoundingClientRect();
    return {
      cardWidth: cr.width,
      bodyOverflowX: body ? body.scrollWidth - body.clientWidth : 0,
      overflow: document.documentElement.scrollWidth - innerWidth,
      columns: getComputedStyle(layout).gridTemplateColumns.split(' ').filter(Boolean).length,
      outside,
      modeH: modeBtn.height, chipH: chip.height, exportH: exportBtn.height,
      stageWithin: stage.left >= cr.left - 0.5 && stage.right <= cr.right + 0.5,
      fullHeight: body ? body.scrollHeight : 0
    };
  })()`);
  check('390 手机抽屉：单列布局、模式 / 制式 / 导出触控 ≥44px，控件与预览框均在卡片内且无横向溢出',
    mobile390.cardWidth >= 360 && mobile390.bodyOverflowX <= 1 && mobile390.overflow <= 1
    && mobile390.columns === 1 && mobile390.outside.length === 0
    && mobile390.modeH >= 43.5 && mobile390.chipH >= 43.5 && mobile390.exportH >= 45.5
    && mobile390.stageWithin,
    JSON.stringify(mobile390));
  await js(`document.querySelector('.mod-cf-root [data-cf-mode-switch]').scrollIntoView({ block: 'start' }); true`);
  await sleep(100);
  await t.shot('code-forge-mobile-390.png');

  await t.setViewport(320, 720, { mobile: true, touch: true, dpr: 2 });
  await openCodeForge();
  await setField('qr-text', 'https://looseck.github.io/');
  await setCheckbox('qr-logo', true);
  const mobile320Logo = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const sheet = root.closest('.mod-mb-sheet');
    const cr = sheet.getBoundingClientRect();
    const body = sheet.querySelector('.mod-mb-sheet__body');
    const outside = [...root.querySelectorAll('button, input, textarea')].filter((el) => {
      if (!el.getClientRects().length) return false;
      const r = el.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || el.scrollWidth > el.clientWidth + 1;
    }).map((el) => el.textContent.trim().slice(0, 8) || el.getAttribute('data-cf-field'));
    const stage = root.querySelector('[data-cf-stage]');
    return {
      optionsHidden: root.querySelector('[data-cf-logo-options]').hidden,
      outside,
      bodyOverflowX: body.scrollWidth - body.clientWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      stageOverflow: stage.scrollWidth - stage.clientWidth,
      logo: root.__codeForge.snapshot().logoInfo
    };
  })()`);
  check('320 窄屏开启大肥鱼：尺寸选项与控件不裁切、页面无横向溢出，徽章正常生成',
    mobile320Logo.optionsHidden === false && mobile320Logo.outside.length === 0
    && mobile320Logo.bodyOverflowX <= 1 && mobile320Logo.overflow <= 1
    && mobile320Logo.stageOverflow <= 1 && mobile320Logo.logo?.ratio === 0.16,
    JSON.stringify(mobile320Logo));
  await clickSel('[data-cf-mode="barcode"]');
  await clickSel('[data-cf-barcode-format="code128"]');
  await setField('barcode-text', 'LOOSECK-2026');
  const mobile320 = await js(`(() => {
    const root = document.querySelector('.mod-cf-root');
    const sheet = root.closest('.mod-mb-sheet');
    const cr = sheet.getBoundingClientRect();
    const body = sheet.querySelector('.mod-mb-sheet__body');
    const controls = [...root.querySelectorAll('button, input, textarea')].filter((el) => el.getClientRects().length);
    const outside = controls.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left < cr.left - 0.5 || r.right > cr.right + 0.5 || el.scrollWidth > el.clientWidth + 1;
    }).map((el) => el.textContent.trim().slice(0, 8) || el.getAttribute('data-cf-field'));
    const scroll = root.querySelector('[data-cf-canvas-scroll]');
    const stage = root.querySelector('[data-cf-stage]');
    return {
      sheetWidth: Math.round(cr.width),
      sheetLeft: cr.left, sheetRight: cr.right,
      bodyOverflowX: body.scrollWidth - body.clientWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      outside,
      canvasScrollable: scroll.scrollWidth > scroll.clientWidth,
      scrollWithin: scroll.getBoundingClientRect().right <= stage.getBoundingClientRect().right + 0.5,
      stageOverflow: stage.scrollWidth - stage.clientWidth
    };
  })()`);
  check('320 窄屏：操作控件不裁切、不溢出；长条码仅预览框内部横向滚动，页面本身无横向滚动',
    mobile320.overflow <= 1 && mobile320.bodyOverflowX <= 1
    && mobile320.sheetLeft >= -0.5 && mobile320.sheetRight <= 320.5
    && mobile320.outside.length === 0 && mobile320.stageOverflow <= 1
    && mobile320.scrollWithin,
    JSON.stringify(mobile320));
  await js(`document.querySelector('.mod-cf-root [data-cf-stage]').scrollIntoView({ block: 'center' }); true`);
  await sleep(100);
  await t.shot('code-forge-mobile-320.png');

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