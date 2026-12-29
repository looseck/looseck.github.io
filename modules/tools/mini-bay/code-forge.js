/* --------------------------------------------------------------------------
   Mini tool: 码图生成器 (CODE_FORGE.EXE)
   Local-only QR Code & linear barcode generator. Inputs never leave the page
   and are not persisted. Pure encoders live in code-forge-core.js.
   -------------------------------------------------------------------------- */
import { MOTION } from '../../../shared/motion.js';
import { initModeIndicator } from '../../../shared/mode-indicator.js';
import { prefersReducedMotion } from '../../../shared/dom.js';
import {
  CodeForgeError,
  QR_ECC_LEVELS,
  QR_ECC_LABELS,
  BARCODE_FORMATS,
  encodeQR,
  encodeBarcode,
  getBarcodeFormat,
  buildWifiPayload,
  buildVCardPayload
} from './code-forge-core.js';
import { WHALE_PATH, WHALE_VIEWBOX } from './code-forge-whale.js';

export const id = 'code-forge';
export const title = '码图生成器';
export const status = 'available';

const PALETTES = Object.freeze({
  bw: { label: '经典黑白', fg: '#0b0f16', bg: '#ffffff' },
  cyan: { label: '赛博青', fg: '#064e4a', bg: '#edfffb' },
  violet: { label: '霓虹紫', fg: '#32156e', bg: '#f5efff' },
  custom: { label: '自定义', fg: '#0b0f16', bg: '#ffffff' }
});
const PNG_RESOLUTIONS = Object.freeze([256, 512, 1024]);
const RETAIL_BARCODES = new Set(['ean13', 'ean8', 'upca']);
// 大肥鱼矢量徽章：正方形底板取二维码前景色，鲸鱼路径取二维码背景色形成反色。
// 方形与旧圆形按等遮挡面积折算（14/18/22% 直径 → 12/16/20% 边长）；开启固定 H 容错。
const QR_LOGO_SIZES = Object.freeze({
  sm: Object.freeze({ label: '小', percent: 12, ratio: 0.12 }),
  md: Object.freeze({ label: '中', percent: 16, ratio: 0.16 }),
  lg: Object.freeze({ label: '大', percent: 20, ratio: 0.20 })
});
const DEFAULT_QR_LOGO_SIZE = 'md';

const DOWNLOAD_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8" stroke="currentColor" stroke-width="1.7"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.6 4.6L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TRASH_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12M10 10.5v5M14 10.5v5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PLACEHOLDER_ICON = '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="6" y="6" width="15" height="15" rx="2" stroke="currentColor" stroke-width="2"/><rect x="27" y="6" width="15" height="15" rx="2" stroke="currentColor" stroke-width="2"/><rect x="6" y="27" width="15" height="15" rx="2" stroke="currentColor" stroke-width="2"/><path d="M27 27h6v6h-6zM36 27h6v6h-6zM27 36h6v6h-6zM36 36h6v6h-6z" stroke="currentColor" stroke-width="2"/></svg>';

const TEMPLATE = `
  <div class="mod-cf-root" data-cf-root data-mode="qr">
    <div class="mod-cf-mode-switch" data-cf-mode-switch role="group" aria-label="生成类型">
      <span class="mod-cf-indicator" data-cf-mode-indicator aria-hidden="true"></span>
      <button type="button" class="mod-cf-mode-btn" data-cf-mode="qr" aria-pressed="true">二维码</button>
      <button type="button" class="mod-cf-mode-btn" data-cf-mode="barcode" aria-pressed="false">条形码</button>
    </div>

    <div class="mod-cf-layout">
      <div class="mod-cf-controls">
        <section class="mod-cf-panel" data-cf-panel="qr" aria-label="二维码设置">
          <div class="mod-cf-block">
            <p class="mod-cf-label">内容类型</p>
            <div class="mod-cf-chips" data-cf-qr-type-switch role="group" aria-label="二维码内容类型">
              <span class="mod-cf-indicator" data-cf-qr-type-indicator aria-hidden="true"></span>
              <button type="button" class="mod-cf-chip" data-cf-qr-type="text" aria-pressed="true">文本 / 网址</button>
              <button type="button" class="mod-cf-chip" data-cf-qr-type="wifi" aria-pressed="false">Wi-Fi</button>
              <button type="button" class="mod-cf-chip" data-cf-qr-type="vcard" aria-pressed="false">名片</button>
            </div>
          </div>

          <div class="mod-cf-form" data-cf-form="text">
            <label class="mod-cf-field">
              <span class="mod-cf-field__label">文本或网址</span>
              <textarea class="mod-cf-input mod-cf-textarea" data-cf-field="qr-text" rows="4" spellcheck="false" autocapitalize="off" placeholder="输入文字、网址或任意内容，实时生成二维码……"></textarea>
            </label>
            <div class="mod-cf-field-meta"><span>UTF-8 编码 · 内容不会上传</span><span data-cf-qr-count>0 字 · 0 字节</span></div>
          </div>

          <div class="mod-cf-form" data-cf-form="wifi" hidden>
            <div class="mod-cf-form-grid">
              <label class="mod-cf-field mod-cf-field--full">
                <span class="mod-cf-field__label">网络名称（SSID）</span>
                <input class="mod-cf-input" type="text" data-cf-field="wifi-ssid" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="例如 Looseck-WiFi">
              </label>
              <label class="mod-cf-field mod-cf-field--full">
                <span class="mod-cf-field__label">密码</span>
                <span class="mod-cf-password">
                  <input class="mod-cf-input" type="password" data-cf-field="wifi-password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Wi-Fi 密码">
                  <button type="button" class="mod-cf-password-toggle" data-cf-toggle-password aria-label="显示密码" aria-pressed="false">显示</button>
                </span>
              </label>
              <div class="mod-cf-field mod-cf-field--full">
                <span class="mod-cf-field__label">加密方式</span>
                <div class="mod-cf-chips" data-cf-wifi-enc-switch role="group" aria-label="Wi-Fi 加密方式">
                  <span class="mod-cf-indicator" data-cf-wifi-enc-indicator aria-hidden="true"></span>
                  <button type="button" class="mod-cf-chip" data-cf-wifi-enc="WPA" aria-pressed="true">WPA / WPA2</button>
                  <button type="button" class="mod-cf-chip" data-cf-wifi-enc="WEP" aria-pressed="false">WEP</button>
                  <button type="button" class="mod-cf-chip" data-cf-wifi-enc="nopass" aria-pressed="false">无密码</button>
                </div>
              </div>
            </div>
            <label class="mod-cf-toggle">
              <input type="checkbox" data-cf-field="wifi-hidden">
              <span class="mod-cf-toggle__track" aria-hidden="true"></span>
              <span>隐藏网络</span>
            </label>
          </div>

          <div class="mod-cf-form" data-cf-form="vcard" hidden>
            <div class="mod-cf-form-grid">
              <label class="mod-cf-field">
                <span class="mod-cf-field__label">姓名 <b>*</b></span>
                <input class="mod-cf-input" type="text" data-cf-field="vcard-name" autocomplete="off" placeholder="例如 张三">
              </label>
              <label class="mod-cf-field">
                <span class="mod-cf-field__label">电话</span>
                <input class="mod-cf-input" type="tel" data-cf-field="vcard-phone" inputmode="tel" autocomplete="off" placeholder="手机或座机">
              </label>
              <label class="mod-cf-field">
                <span class="mod-cf-field__label">公司 / 组织</span>
                <input class="mod-cf-input" type="text" data-cf-field="vcard-org" autocomplete="off" placeholder="例如 LOOSECK">
              </label>
              <label class="mod-cf-field">
                <span class="mod-cf-field__label">邮箱</span>
                <input class="mod-cf-input" type="email" data-cf-field="vcard-email" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="name@example.com">
              </label>
            </div>
          </div>

          <p class="mod-cf-error" data-cf-error="qr" role="alert" hidden></p>

          <div class="mod-cf-block">
            <p class="mod-cf-label">容错等级</p>
            <div class="mod-cf-chips" data-cf-ecc-switch role="group" aria-label="二维码容错等级">
              <span class="mod-cf-indicator" data-cf-ecc-indicator aria-hidden="true"></span>
              ${QR_ECC_LEVELS.map((level, index) => `<button type="button" class="mod-cf-chip" data-cf-ecc="${level}" aria-pressed="${level === 'M' ? 'true' : 'false'}">${QR_ECC_LABELS[level]}</button>`).join('')}
            </div>
            <p class="mod-cf-help">等级越高越抗污损，但可容纳的内容会变少；默认 M 适合大多数场景，开启中心大肥鱼后自动使用 H。</p>
          </div>

          <div class="mod-cf-block mod-cf-logo-block">
            <p class="mod-cf-label">中心大肥鱼</p>
            <label class="mod-cf-toggle">
              <input type="checkbox" data-cf-field="qr-logo">
              <span class="mod-cf-toggle__track" aria-hidden="true"></span>
              <span>把大肥鱼织进二维码中心</span>
            </label>
            <div class="mod-cf-logo-options" data-cf-logo-options hidden>
              <div class="mod-cf-chips" data-cf-logo-size-switch role="group" aria-label="中心大肥鱼尺寸">
                <span class="mod-cf-indicator" data-cf-logo-size-indicator aria-hidden="true"></span>
                ${Object.entries(QR_LOGO_SIZES).map(([key, item]) => `<button type="button" class="mod-cf-chip" data-cf-logo-size="${key}" aria-pressed="${key === DEFAULT_QR_LOGO_SIZE ? 'true' : 'false'}">${item.label} ${item.percent}%</button>`).join('')}
              </div>
              <p class="mod-cf-help">方形底板跟随前景色、鲸鱼图标反色跟随背景色；尺寸按等遮挡面积折算，不遮挡定位角。</p>
            </div>
          </div>
        </section>

        <section class="mod-cf-panel" data-cf-panel="barcode" aria-label="条形码设置" hidden>
          <div class="mod-cf-block">
            <p class="mod-cf-label">条形码制式</p>
            <div class="mod-cf-chips mod-cf-chips--formats" data-cf-barcode-format-switch role="group" aria-label="条形码制式">
              <span class="mod-cf-indicator" data-cf-barcode-format-indicator aria-hidden="true"></span>
              <button type="button" class="mod-cf-chip" data-cf-barcode-format="code128" aria-pressed="true">Code 128</button>
              <button type="button" class="mod-cf-chip" data-cf-barcode-format="ean13" aria-pressed="false">EAN-13</button>
              <button type="button" class="mod-cf-chip" data-cf-barcode-format="ean8" aria-pressed="false">EAN-8</button>
              <button type="button" class="mod-cf-chip" data-cf-barcode-format="upca" aria-pressed="false">UPC-A</button>
              <button type="button" class="mod-cf-chip" data-cf-barcode-format="code39" aria-pressed="false">Code 39</button>
            </div>
          </div>

          <div class="mod-cf-form">
            <label class="mod-cf-field">
              <span class="mod-cf-field__label">条码内容</span>
              <input class="mod-cf-input" type="text" data-cf-field="barcode-text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="输入字母、数字或符号，例如 LOOSECK-2026">
            </label>
            <div class="mod-cf-field-meta"><span data-cf-barcode-hint>通用 ASCII 条码，纯数字自动用 Code C 压缩</span><span data-cf-barcode-count>0 字符</span></div>
          </div>

          <p class="mod-cf-error" data-cf-error="barcode" role="alert" hidden></p>

          <label class="mod-cf-toggle">
            <input type="checkbox" data-cf-field="barcode-show-text" checked>
            <span class="mod-cf-toggle__track" aria-hidden="true"></span>
            <span>底部显示可读文字</span>
          </label>
        </section>
      </div>

      <aside class="mod-cf-preview" aria-label="预览与导出">
        <div class="mod-cf-stage" data-cf-stage>
          <div class="mod-cf-canvas-scroll" data-cf-canvas-scroll>
            <canvas class="mod-cf-canvas" data-cf-canvas role="img" aria-label="生成的二维码或条形码预览" hidden></canvas>
          </div>
          <div class="mod-cf-placeholder" data-cf-placeholder>
            ${PLACEHOLDER_ICON}
            <p data-cf-placeholder-text>输入内容后实时生成</p>
          </div>
        </div>
        <p class="mod-cf-info" data-cf-info></p>
        <p class="mod-cf-warning" data-cf-warning role="status" hidden></p>

        <div class="mod-cf-style">
          <p class="mod-cf-label">配色</p>
          <div class="mod-cf-chips" data-cf-palette-switch role="group" aria-label="配色方案">
            <span class="mod-cf-indicator" data-cf-palette-indicator aria-hidden="true"></span>
            <button type="button" class="mod-cf-chip" data-cf-palette="bw" aria-pressed="true">经典黑白</button>
            <button type="button" class="mod-cf-chip" data-cf-palette="cyan" aria-pressed="false">赛博青</button>
            <button type="button" class="mod-cf-chip" data-cf-palette="violet" aria-pressed="false">霓虹紫</button>
            <button type="button" class="mod-cf-chip" data-cf-palette="custom" aria-pressed="false">自定义</button>
          </div>
          <div class="mod-cf-custom-colors" data-cf-custom-colors hidden>
            <label class="mod-cf-color-field"><span>前景色</span><input type="color" data-cf-field="custom-fg" value="#0b0f16"></label>
            <label class="mod-cf-color-field"><span>背景色</span><input type="color" data-cf-field="custom-bg" value="#ffffff"></label>
          </div>
        </div>

        <div class="mod-cf-style">
          <p class="mod-cf-label">PNG 分辨率</p>
          <div class="mod-cf-chips" data-cf-png-switch role="group" aria-label="PNG 导出分辨率">
            <span class="mod-cf-indicator" data-cf-png-indicator aria-hidden="true"></span>
            ${PNG_RESOLUTIONS.map((size) => `<button type="button" class="mod-cf-chip" data-cf-png="${size}" aria-pressed="${size === 512 ? 'true' : 'false'}">${size}px</button>`).join('')}
          </div>
        </div>

        <div class="mod-cf-export-row">
          <button type="button" class="mod-cf-btn mod-cf-btn--primary" data-cf-download="png" disabled>${DOWNLOAD_ICON}<span>下载 PNG</span></button>
          <button type="button" class="mod-cf-btn" data-cf-download="svg" disabled>${DOWNLOAD_ICON}<span>下载 SVG</span></button>
        </div>
        <div class="mod-cf-export-row mod-cf-export-row--secondary">
          <button type="button" class="mod-cf-btn mod-cf-btn--quiet" data-cf-copy disabled><span class="mod-cf-btn__icon" data-cf-copy-icon>${COPY_ICON}</span><span data-cf-copy-label>复制图片</span></button>
          <button type="button" class="mod-cf-btn mod-cf-btn--quiet" data-cf-clear disabled>${TRASH_ICON}<span>清空</span></button>
        </div>
      </aside>
    </div>

    <div class="mod-cf-status" data-cf-status role="status" aria-live="polite">
      <i class="mod-cf-status__dot" aria-hidden="true"></i>
      <span data-cf-status-text>等待输入内容</span>
    </div>
  </div>
`;

/* ---------- Colour helpers ---------- */

function parseHexColor(value) {
  const match = /^#?([\da-f]{6})$/i.exec(String(value || '').trim());
  if (!match) return null;
  const hex = match[1];
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16)
  };
}

function relativeLuminance(rgb) {
  const channel = (value) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(foreground, background) {
  const fg = parseHexColor(foreground);
  const bg = parseHexColor(background);
  if (!fg || !bg) return 1;
  const lumA = relativeLuminance(fg);
  const lumB = relativeLuminance(bg);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function escapeXML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function timestampForFile(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function drawWhaleBadge(ctx, cx, cy, side, colors) {
  const snapped = Math.max(1, Math.round(side));
  const left = Math.round(cx - snapped / 2);
  const top = Math.round(cy - snapped / 2);
  ctx.save();
  ctx.fillStyle = colors.fg;
  ctx.fillRect(left, top, snapped, snapped);
  const scale = snapped / WHALE_VIEWBOX;
  ctx.translate(left + snapped / 2, top + snapped / 2);
  ctx.scale(scale, scale);
  ctx.translate(-WHALE_VIEWBOX / 2, -WHALE_VIEWBOX / 2);
  ctx.fillStyle = colors.bg;
  ctx.fill(new Path2D(WHALE_PATH));
  ctx.restore();
  return {
    centerX: left + snapped / 2,
    centerY: top + snapped / 2,
    side: snapped
  };
}

function drawQRToCanvas(canvas, qr, colors, targetPx = null, logoSpec = null) {
  const total = qr.size + qr.quietZone * 2;
  let unit;
  if (targetPx) {
    unit = Math.max(1, Math.floor(targetPx / total));
  } else {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const stage = canvas.closest('[data-cf-stage]');
    const available = Math.min(260, Math.max(140, (stage?.clientWidth || 280) - 28));
    const cssUnit = Math.max(1, Math.floor(available / total));
    unit = Math.max(2, Math.round(cssUnit * dpr));
    canvas.style.width = `${cssUnit * total}px`;
    canvas.style.height = `${cssUnit * total}px`;
  }
  const pixelSize = total * unit;
  canvas.width = pixelSize;
  canvas.height = pixelSize;
  if (targetPx) {
    canvas.style.width = `${pixelSize}px`;
    canvas.style.height = `${pixelSize}px`;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, pixelSize, pixelSize);
  ctx.fillStyle = colors.fg;
  const offset = qr.quietZone;
  for (let y = 0; y < qr.size; y += 1) {
    const row = qr.modules[y];
    for (let x = 0; x < qr.size; x += 1) {
      if (row[x]) ctx.fillRect((x + offset) * unit, (y + offset) * unit, unit, unit);
    }
  }
  let logoInfo = null;
  if (logoSpec?.enabled) {
    const symbolSide = qr.size * unit;
    const side = symbolSide * logoSpec.ratio;
    const centerX = (offset + qr.size / 2) * unit;
    const centerY = centerX;
    const badge = drawWhaleBadge(ctx, centerX, centerY, side, colors);
    logoInfo = {
      label: logoSpec.label,
      percent: logoSpec.percent,
      ratio: logoSpec.ratio,
      centerX: badge.centerX,
      centerY: badge.centerY,
      side: badge.side,
      badgeColor: colors.fg,
      fishColor: colors.bg
    };
  }
  return { width: pixelSize, height: pixelSize, logo: logoInfo };
}

function drawBarcodeToCanvas(canvas, barcode, colors, { showText, exportMode = false } = {}) {
  const totalModules = barcode.quietLeft + barcode.moduleCount + barcode.quietRight;
  const showRetailText = RETAIL_BARCODES.has(barcode.symbology);
  const withText = showRetailText ? true : Boolean(showText);
  let moduleWidth;
  let pixelRatio;
  let barHeight;
  let textHeight;
  let logicalW;
  let logicalH;
  if (exportMode) {
    moduleWidth = 4;
    pixelRatio = 1;
    barHeight = 116;
    textHeight = withText ? 40 : 0;
    logicalW = totalModules * moduleWidth;
    logicalH = barHeight + textHeight;
  } else {
    moduleWidth = 2;
    pixelRatio = Math.max(1, Math.ceil(Math.min(window.devicePixelRatio || 1, 2)));
    barHeight = 88;
    textHeight = withText ? 30 : 0;
    logicalW = totalModules * moduleWidth;
    logicalH = barHeight + textHeight + 4;
  }
  canvas.width = Math.max(1, Math.round(logicalW * pixelRatio));
  canvas.height = Math.max(1, Math.round(logicalH * pixelRatio));
  canvas.style.width = `${logicalW}px`;
  canvas.style.height = `${logicalH}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(pixelRatio, pixelRatio);
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, logicalW, logicalH);
  ctx.fillStyle = colors.fg;
  const guardExtra = 8;
  const inGuard = (index) => barcode.guardRanges.some(([start, end]) => index >= start && index < end);
  for (let i = 0; i < barcode.moduleCount; i += 1) {
    if (!barcode.modules[i]) continue;
    const x = (barcode.quietLeft + i) * moduleWidth;
    const h = barHeight + (inGuard(i) ? guardExtra : 0);
    ctx.fillRect(x, 0, moduleWidth, h);
  }
  if (withText) {
    const fontSize = exportMode ? 18 : 14;
    ctx.font = `600 ${fontSize}px "Cascadia Code", "SFMono-Regular", Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(barcode.humanReadable, logicalW / 2, barHeight + (textHeight / 2) + (exportMode ? 2 : 1));
  }
  return { width: logicalW, height: logicalH, pixelWidth: canvas.width, pixelHeight: canvas.height };
}

function buildWhaleBadgeSVG(result, colors, logoSpec) {
  if (!logoSpec?.enabled) return '';
  const side = result.size * logoSpec.ratio;
  const cx = result.quietZone + result.size / 2;
  const cy = cx;
  const x = cx - side / 2;
  const y = cy - side / 2;
  const scale = side / WHALE_VIEWBOX;
  return `<g data-code-logo="whale" data-badge="square" shape-rendering="geometricPrecision"><rect x="${x}" y="${y}" width="${side}" height="${side}" fill="${colors.fg}"/><g transform="translate(${cx} ${cy}) scale(${scale}) translate(${-WHALE_VIEWBOX / 2} ${-WHALE_VIEWBOX / 2})"><path d="${WHALE_PATH}" fill="${colors.bg}"/></g></g>`;
}

function buildSVG(result, colors, showText, targetResolution, logoSpec = null) {
  if (result.kind === 'qr') {
    const total = result.size + result.quietZone * 2;
    const parts = [];
    for (let y = 0; y < result.size; y += 1) {
      const row = result.modules[y];
      for (let x = 0; x < result.size; x += 1) {
        if (row[x]) parts.push(`M${x + result.quietZone} ${y + result.quietZone}h1v1h-1z`);
      }
    }
    const unit = Math.max(1, Math.floor(targetResolution / total));
    const side = total * unit;
    const logo = buildWhaleBadgeSVG(result, colors, logoSpec);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${side}" height="${side}" shape-rendering="crispEdges" role="img" aria-label="二维码"><rect width="${total}" height="${total}" fill="${colors.bg}"/><path d="${parts.join('')}" fill="${colors.fg}"/>${logo}</svg>`;
  }

  const totalModules = result.quietLeft + result.moduleCount + result.quietRight;
  const showRetailText = RETAIL_BARCODES.has(result.symbology);
  const withText = showRetailText ? true : Boolean(showText);
  const barHeight = 116;
  const guardExtra = 8;
  const height = barHeight + (withText ? 40 : 8);
  const inGuard = (index) => result.guardRanges.some(([start, end]) => index >= start && index < end);
  const pathParts = [];
  for (let i = 0; i < result.moduleCount; i += 1) {
    if (!result.modules[i]) continue;
    const x = result.quietLeft + i;
    const h = barHeight + (inGuard(i) ? guardExtra : 0);
    pathParts.push(`M${x} 0h1v${h}h-1z`);
  }
  const text = withText
    ? `<text x="${totalModules / 2}" y="${barHeight + 27}" text-anchor="middle" font-family="'Cascadia Code','SFMono-Regular',Consolas,monospace" font-size="18" font-weight="600" fill="${colors.fg}">${escapeXML(result.humanReadable)}</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${height}" width="${totalModules * 4}" height="${height * 4}" shape-rendering="crispEdges" role="img" aria-label="${escapeXML(result.label)} 条形码"><rect width="${totalModules}" height="${height}" fill="${colors.bg}"/><path d="${pathParts.join('')}" fill="${colors.fg}"/>${text}</svg>`;
}

function canvasToBlob(canvas, type = 'image/png') {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('Canvas 导出不可用'));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('图片编码失败'));
    }, type);
  });
}

/* ---------- Mount ---------- */

export function mount(container) {
  container.innerHTML = TEMPLATE;
  const root = container.querySelector('[data-cf-root]');
  const $ = (selector) => root.querySelector(selector);
  const $$ = (selector) => Array.from(root.querySelectorAll(selector));
  const controller = new AbortController();
  const { signal } = controller;

  const state = {
    mode: 'qr',
    qrType: 'text',
    qrText: '',
    wifi: { ssid: '', password: '', encryption: 'WPA', hidden: false },
    vcard: { name: '', phone: '', org: '', email: '' },
    ecc: 'M',
    eccBeforeLogo: 'M',
    qrLogo: false,
    qrLogoSize: DEFAULT_QR_LOGO_SIZE,
    palette: 'bw',
    customFg: '#0b0f16',
    customBg: '#ffffff',
    pngResolution: 512,
    barcodeFormat: 'code128',
    barcodeText: '',
    barcodeShowText: true
  };

  let disposed = false;
  let renderTimer = 0;
  let resizeFrame = 0;
  let copyFeedbackTimer = 0;
  let lastResult = null;
  let lastError = null;
  let lastIdleMessage = '';
  let contrastWarning = null;
  let lastLogoInfo = null;
  let lastSvgExport = null;
  let previewAnimatedOnce = false;
  let statusAnim = null;
  let previewAnim = null;
  const objectUrls = new Set();

  const refs = {
    panels: { qr: $('[data-cf-panel="qr"]'), barcode: $('[data-cf-panel="barcode"]') },
    forms: {
      text: $('[data-cf-form="text"]'),
      wifi: $('[data-cf-form="wifi"]'),
      vcard: $('[data-cf-form="vcard"]')
    },
    qrText: $('[data-cf-field="qr-text"]'),
    qrCount: $('[data-cf-qr-count]'),
    qrLogo: $('[data-cf-field="qr-logo"]'),
    logoOptions: $('[data-cf-logo-options]'),
    eccButtons: $$('[data-cf-ecc]'),
    wifiSsid: $('[data-cf-field="wifi-ssid"]'),
    wifiPassword: $('[data-cf-field="wifi-password"]'),
    wifiHidden: $('[data-cf-field="wifi-hidden"]'),
    passwordToggle: $('[data-cf-toggle-password]'),
    vcardName: $('[data-cf-field="vcard-name"]'),
    barcodeText: $('[data-cf-field="barcode-text"]'),
    barcodeHint: $('[data-cf-barcode-hint]'),
    barcodeCount: $('[data-cf-barcode-count]'),
    barcodeShowText: $('[data-cf-field="barcode-show-text"]'),
    errors: { qr: $('[data-cf-error="qr"]'), barcode: $('[data-cf-error="barcode"]') },
    customColors: $('[data-cf-custom-colors]'),
    customFg: $('[data-cf-field="custom-fg"]'),
    customBg: $('[data-cf-field="custom-bg"]'),
    stage: $('[data-cf-stage]'),
    canvasScroll: $('[data-cf-canvas-scroll]'),
    canvas: $('[data-cf-canvas]'),
    placeholder: $('[data-cf-placeholder]'),
    placeholderText: $('[data-cf-placeholder-text]'),
    info: $('[data-cf-info]'),
    warning: $('[data-cf-warning]'),
    status: $('[data-cf-status]'),
    statusText: $('[data-cf-status-text]'),
    copyBtn: $('[data-cf-copy]'),
    copyIcon: $('[data-cf-copy-icon]'),
    copyLabel: $('[data-cf-copy-label]'),
    clearBtn: $('[data-cf-clear]'),
    downloadPng: $('[data-cf-download="png"]'),
    downloadSvg: $('[data-cf-download="svg"]')
  };

  const groups = {};
  function setupGroup(name, containerSelector, indicatorSelector, buttonSelector) {
    const groupContainer = $(containerSelector);
    const indicator = $(indicatorSelector);
    const buttons = Array.from(groupContainer.querySelectorAll(buttonSelector));
    const ctrl = initModeIndicator({ container: groupContainer, indicator, buttons, signal });
    groups[name] = { container: groupContainer, indicator, buttons, ctrl };
  }
  setupGroup('mode', '[data-cf-mode-switch]', '[data-cf-mode-indicator]', '[data-cf-mode]');
  setupGroup('qrType', '[data-cf-qr-type-switch]', '[data-cf-qr-type-indicator]', '[data-cf-qr-type]');
  setupGroup('ecc', '[data-cf-ecc-switch]', '[data-cf-ecc-indicator]', '[data-cf-ecc]');
  setupGroup('logoSize', '[data-cf-logo-size-switch]', '[data-cf-logo-size-indicator]', '[data-cf-logo-size]');
  setupGroup('wifiEnc', '[data-cf-wifi-enc-switch]', '[data-cf-wifi-enc-indicator]', '[data-cf-wifi-enc]');
  setupGroup('barcodeFormat', '[data-cf-barcode-format-switch]', '[data-cf-barcode-format-indicator]', '[data-cf-barcode-format]');
  setupGroup('palette', '[data-cf-palette-switch]', '[data-cf-palette-indicator]', '[data-cf-palette]');
  setupGroup('pngRes', '[data-cf-png-switch]', '[data-cf-png-indicator]', '[data-cf-png]');

  function setPressed(groupName, attribute, value) {
    const group = groups[groupName];
    if (!group) return;
    group.buttons.forEach((button) => {
      const active = button.getAttribute(attribute) === String(value);
      button.setAttribute('aria-pressed', String(active));
    });
    group.ctrl.move(true);
  }

  function refreshIndicator(groupName) {
    const group = groups[groupName];
    if (!group) return;
    window.requestAnimationFrame(() => {
      if (!disposed) group.ctrl.refresh();
    });
  }

  function getColors() {
    if (state.palette === 'custom') {
      return { fg: state.customFg || '#0b0f16', bg: state.customBg || '#ffffff' };
    }
    const palette = PALETTES[state.palette] || PALETTES.bw;
    return { fg: palette.fg, bg: palette.bg };
  }

  function activeHasContent() {
    if (state.mode === 'qr') {
      if (state.qrType === 'text') return state.qrText.length > 0;
      if (state.qrType === 'wifi') return Boolean(state.wifi.ssid || state.wifi.password || state.wifi.hidden);
      return Boolean(state.vcard.name || state.vcard.phone || state.vcard.org || state.vcard.email);
    }
    return state.barcodeText.length > 0;
  }

  function updateCounts() {
    const bytes = new TextEncoder().encode(state.qrText).length;
    refs.qrCount.textContent = `${Array.from(state.qrText).length} 字 · ${bytes} 字节`;
    refs.barcodeCount.textContent = `${Array.from(state.barcodeText).length} 字符`;
    syncClearButton();
  }

  function syncClearButton() {
    refs.clearBtn.disabled = !activeHasContent();
  }

  function syncBarcodeHint() {
    const meta = getBarcodeFormat(state.barcodeFormat);
    refs.barcodeText.placeholder = meta.placeholder;
    refs.barcodeHint.textContent = meta.desc;
    const retail = RETAIL_BARCODES.has(state.barcodeFormat);
    refs.barcodeShowText.disabled = retail;
    if (retail) refs.barcodeShowText.checked = true;
    else refs.barcodeShowText.checked = state.barcodeShowText;
  }

  function syncLogoUi() {
    refs.qrLogo.checked = state.qrLogo;
    refs.logoOptions.hidden = !state.qrLogo;
    refs.eccButtons.forEach((button) => {
      button.disabled = state.qrLogo;
    });
  }

  function getLogoSpec() {
    const size = QR_LOGO_SIZES[state.qrLogoSize] || QR_LOGO_SIZES[DEFAULT_QR_LOGO_SIZE];
    return {
      enabled: state.qrLogo,
      sizeKey: state.qrLogoSize,
      label: size.label,
      percent: size.percent,
      ratio: size.ratio
    };
  }

  function syncUi() {
    root.dataset.mode = state.mode;
    refs.panels.qr.hidden = state.mode !== 'qr';
    refs.panels.barcode.hidden = state.mode !== 'barcode';
    Object.entries(refs.forms).forEach(([key, form]) => {
      form.hidden = key !== state.qrType;
    });
    refs.customColors.hidden = state.palette !== 'custom';
    syncLogoUi();
    syncBarcodeHint();
  }

  function setStatus(text, tone = 'idle', flash = true) {
    const changed = refs.statusText.textContent !== text;
    refs.statusText.textContent = text;
    refs.status.dataset.tone = tone;
    if (!flash || !changed || prefersReducedMotion()) return;
    if (statusAnim) {
      try { statusAnim.cancel(); } catch {}
    }
    statusAnim = refs.status.animate(
      [
        { opacity: 0.55, transform: 'translateX(-2px)' },
        { opacity: 1, transform: 'translateX(0)' }
      ],
      { duration: MOTION.fast, easing: MOTION.easeFast }
    );
    statusAnim.addEventListener('finish', () => { statusAnim = null; }, { once: true });
  }

  function setError(message, panel = state.mode) {
    Object.entries(refs.errors).forEach(([key, element]) => {
      const show = Boolean(message) && key === panel;
      element.hidden = !show;
      element.textContent = show ? message : '';
    });
  }

  function setActionsEnabled(enabled) {
    refs.downloadPng.disabled = !enabled;
    refs.downloadSvg.disabled = !enabled;
    refs.copyBtn.disabled = !enabled;
  }

  function showPlaceholder(message, isError = false) {
    refs.canvas.hidden = true;
    refs.placeholder.hidden = false;
    refs.placeholderText.textContent = message;
    refs.stage.classList.toggle('is-error', Boolean(isError));
    refs.info.textContent = '';
  }

  function hidePlaceholder() {
    refs.placeholder.hidden = true;
    refs.canvas.hidden = false;
    refs.stage.classList.remove('is-error');
  }

  function animatePreviewSwitch() {
    if (prefersReducedMotion()) return;
    if (previewAnim) {
      try { previewAnim.cancel(); } catch {}
    }
    previewAnim = refs.stage.animate(
      [
        { opacity: 0.5, transform: 'scale(0.985)' },
        { opacity: 1, transform: 'scale(1)' }
      ],
      { duration: MOTION.fast, easing: MOTION.easeFast }
    );
    previewAnim.addEventListener('finish', () => { previewAnim = null; }, { once: true });
  }

  function computePayload() {
    if (state.mode === 'qr') {
      if (state.qrType === 'text') {
        if (!state.qrText.length) return { idle: '输入文本或网址后实时生成' };
        return { text: state.qrText, label: '文本 / 网址' };
      }
      if (state.qrType === 'wifi') {
        if (!state.wifi.ssid.trim()) return { idle: '填写 Wi-Fi 网络名称后生成' };
        return {
          text: buildWifiPayload({
            ssid: state.wifi.ssid,
            password: state.wifi.password,
            encryption: state.wifi.encryption,
            hidden: state.wifi.hidden
          }),
          label: 'Wi-Fi'
        };
      }
      if (!state.vcard.name.trim()) return { idle: '填写姓名后生成名片二维码' };
      return {
        text: buildVCardPayload(state.vcard),
        label: '名片 vCard'
      };
    }
    if (!state.barcodeText.trim()) return { idle: '输入条码内容后实时生成' };
    return { text: state.barcodeText, label: getBarcodeFormat(state.barcodeFormat).label };
  }

  function renderNow({ animatePreview = false } = {}) {
    if (renderTimer) {
      window.clearTimeout(renderTimer);
      renderTimer = 0;
    }
    if (disposed) return;
    lastError = null;
    lastIdleMessage = '';
    lastLogoInfo = null;
    lastSvgExport = null;
    let result = null;
    let error = null;
    let payload = null;
    try {
      payload = computePayload();
      if (!payload.idle) {
        if (state.mode === 'qr') {
          result = encodeQR(payload.text, state.ecc);
        } else {
          result = encodeBarcode(state.barcodeFormat, payload.text);
        }
      }
    } catch (err) {
      if (err instanceof CodeForgeError) {
        error = err;
      } else {
        error = new CodeForgeError('UNEXPECTED', err instanceof Error ? err.message : '生成失败，请检查输入');
      }
    }

    const colors = getColors();
    if (error) {
      contrastWarning = null;
      refs.warning.hidden = true;
      lastResult = null;
      lastError = error;
      setError(error.message);
      showPlaceholder('检查输入后重试', true);
      setActionsEnabled(false);
      setStatus(error.message, 'warn');
      return;
    }

    if (!result) {
      contrastWarning = null;
      refs.warning.hidden = true;
      lastResult = null;
      lastIdleMessage = payload?.idle || '等待输入内容';
      setError('');
      showPlaceholder(lastIdleMessage);
      setActionsEnabled(false);
      setStatus(lastIdleMessage, 'idle');
      return;
    }

    const ratio = contrastRatio(colors.fg, colors.bg);
    contrastWarning = ratio < 4.5 ? ratio : null;
    refs.warning.hidden = !contrastWarning;
    if (contrastWarning) {
      refs.warning.textContent = `配色对比度偏低（${ratio.toFixed(1)}:1），可能影响扫码，建议恢复经典黑白。`;
    }

    lastResult = result;
    setError('');
    let infoText = '';
    let statusText = '';
    const paletteLabel = PALETTES[state.palette]?.label || '自定义';
    const logoSpec = getLogoSpec();
    if (result.kind === 'qr') {
      const info = drawQRToCanvas(refs.canvas, result, colors, null, logoSpec);
      if (!info) {
        showPlaceholder('当前浏览器无法绘制预览', true);
        setActionsEnabled(false);
        setStatus('当前浏览器无法绘制预览', 'warn');
        return;
      }
      lastLogoInfo = info.logo || null;
      hidePlaceholder();
      const logoInfoText = logoSpec.enabled ? ` · 大肥鱼徽章 ${logoSpec.percent}%` : '';
      const logoStatusText = logoSpec.enabled ? ` · 大肥鱼 ${logoSpec.percent}%` : '';
      infoText = `二维码 · 版本 V${result.version} · 纠错 ${result.ecc}${logoInfoText} · ${result.size}×${result.size} 模块 · ${result.byteLength} 字节 · ${paletteLabel}`;
      statusText = `已生成 · 二维码 · V${result.version} · ${result.ecc} 容错${logoStatusText} · ${result.size}×${result.size} 模块`;
      if (!previewAnimatedOnce || animatePreview) {
        animatePreviewSwitch();
        previewAnimatedOnce = true;
      }
    } else {
      const showText = state.barcodeShowText || RETAIL_BARCODES.has(result.symbology);
      const info = drawBarcodeToCanvas(refs.canvas, result, colors, { showText, exportMode: false });
      if (!info) {
        showPlaceholder('当前浏览器无法绘制预览', true);
        setActionsEnabled(false);
        setStatus('当前浏览器无法绘制预览', 'warn');
        return;
      }
      hidePlaceholder();
      refs.canvasScroll.scrollLeft = 0;
      const extra = [];
      if (result.checkDigitAdded) extra.push(`已补校验位 ${result.checksum}`);
      else if (result.symbology === 'code128' && result.checksum !== null && result.checksum !== undefined) extra.push(`校验和 ${result.checksum}`);
      if (result.inputTransformed) extra.push('已转为大写');
      infoText = `${result.label} · ${result.moduleCount} 模块 · ${paletteLabel}${extra.length ? ` · ${extra.join(' · ')}` : ''}`;
      statusText = `已生成 · ${result.label} · ${result.text.length} 字符${extra.length ? ` · ${extra.join(' · ')}` : ''}`;
      if (!previewAnimatedOnce || animatePreview) {
        animatePreviewSwitch();
        previewAnimatedOnce = true;
      }
    }
    refs.info.textContent = infoText;
    setActionsEnabled(true);
    setStatus(statusText, contrastWarning ? 'warn' : 'ok');
  }

  function queueRender() {
    if (disposed) return;
    if (renderTimer) window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(() => {
      renderTimer = 0;
      renderNow();
    }, 200);
  }

  function clearCurrentInput() {
    if (state.mode === 'qr') {
      if (state.qrType === 'text') {
        state.qrText = '';
        refs.qrText.value = '';
      } else if (state.qrType === 'wifi') {
        state.wifi = { ssid: '', password: '', encryption: 'WPA', hidden: false };
        refs.wifiSsid.value = '';
        refs.wifiPassword.value = '';
        refs.wifiPassword.type = 'password';
        refs.passwordToggle.textContent = '显示';
        refs.passwordToggle.setAttribute('aria-pressed', 'false');
        refs.passwordToggle.setAttribute('aria-label', '显示密码');
        refs.wifiHidden.checked = false;
        setPressed('wifiEnc', 'data-cf-wifi-enc', 'WPA');
      } else {
        state.vcard = { name: '', phone: '', org: '', email: '' };
        ['vcard-name', 'vcard-phone', 'vcard-org', 'vcard-email'].forEach((field) => {
          const input = $(`[data-cf-field="${field}"]`);
          if (input) input.value = '';
        });
      }
    } else {
      state.barcodeText = '';
      refs.barcodeText.value = '';
    }
    updateCounts();
    syncClearButton();
    renderNow();
    const focusTarget = state.mode === 'qr'
      ? state.qrType === 'text' ? refs.qrText : state.qrType === 'wifi' ? refs.wifiSsid : refs.vcardName
      : refs.barcodeText;
    focusTarget?.focus({ preventScroll: true });
  }

  function buildExportCanvas(result, colors) {
    const canvas = document.createElement('canvas');
    if (result.kind === 'qr') {
      drawQRToCanvas(canvas, result, colors, state.pngResolution, getLogoSpec());
    } else {
      const showText = state.barcodeShowText || RETAIL_BARCODES.has(result.symbology);
      drawBarcodeToCanvas(canvas, result, colors, { showText, exportMode: true });
    }
    return canvas;
  }

  function makeFilename(extension) {
    const base = state.mode === 'qr' ? 'qr' : state.barcodeFormat;
    return `code-forge-${base}-${timestampForFile()}.${extension}`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    objectUrls.add(url);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => {
      if (objectUrls.has(url)) {
        URL.revokeObjectURL(url);
        objectUrls.delete(url);
      }
    }, 1200);
  }

  async function handleDownload(format) {
    if (!lastResult) return;
    try {
      const colors = getColors();
      if (format === 'svg') {
        const showText = state.barcodeShowText || (lastResult.kind === 'barcode' && RETAIL_BARCODES.has(lastResult.symbology));
        const logoSpec = getLogoSpec();
        const svg = buildSVG(lastResult, colors, showText, state.pngResolution, logoSpec);
        lastSvgExport = {
          containsFish: svg.includes('data-code-logo="whale"'),
          squareBadge: svg.includes('data-badge="square"'),
          badgeFill: logoSpec.enabled ? colors.fg : null,
          fishFill: logoSpec.enabled ? colors.bg : null,
          geometricPrecision: svg.includes('shape-rendering="geometricPrecision"'),
          length: svg.length
        };
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        downloadBlob(blob, makeFilename('svg'));
        setStatus(`已导出 SVG · ${lastResult.kind === 'qr' ? `二维码 V${lastResult.version}` : lastResult.label}`, 'ok');
      } else {
        const exportCanvas = buildExportCanvas(lastResult, colors);
        const blob = await canvasToBlob(exportCanvas, 'image/png');
        downloadBlob(blob, makeFilename('png'));
        setStatus(`已导出 PNG · ${exportCanvas.width}×${exportCanvas.height}`, 'ok');
      }
    } catch (err) {
      setStatus(`导出失败：${err instanceof Error ? err.message : '请重试'}`, 'warn');
    }
  }

  function flashCopyFeedback(success) {
    if (copyFeedbackTimer) window.clearTimeout(copyFeedbackTimer);
    refs.copyLabel.textContent = success ? '已复制图片' : '复制图片';
    refs.copyIcon.innerHTML = success ? CHECK_ICON : COPY_ICON;
    refs.copyBtn.classList.toggle('is-copied', success);
    if (success) {
      copyFeedbackTimer = window.setTimeout(() => {
        copyFeedbackTimer = 0;
        refs.copyLabel.textContent = '复制图片';
        refs.copyIcon.innerHTML = COPY_ICON;
        refs.copyBtn.classList.remove('is-copied');
      }, 1600);
    }
  }

  async function handleCopyImage() {
    if (!lastResult) return;
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard || typeof navigator.clipboard.write !== 'function') {
      setStatus('当前浏览器不支持复制图片，请使用「下载 PNG」', 'warn');
      return;
    }
    try {
      const exportCanvas = buildExportCanvas(lastResult, getColors());
      const blob = await canvasToBlob(exportCanvas, 'image/png');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      flashCopyFeedback(true);
      setStatus('已复制图片到剪贴板', 'ok');
    } catch (err) {
      flashCopyFeedback(false);
      setStatus('复制图片失败：浏览器未允许剪贴板写入，请使用「下载 PNG」', 'warn');
    }
  }

  /* ---------- Events ---------- */

  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('button') : null;
    if (!target || !root.contains(target)) return;

    if (target.matches('[data-cf-mode]')) {
      const next = target.dataset.cfMode === 'barcode' ? 'barcode' : 'qr';
      if (next === state.mode) return;
      state.mode = next;
      setPressed('mode', 'data-cf-mode', next);
      syncUi();
      refreshIndicator('qrType');
      refreshIndicator('ecc');
      refreshIndicator('barcodeFormat');
      refreshIndicator('wifiEnc');
      animatePreviewSwitch();
      renderNow();
      return;
    }

    if (target.matches('[data-cf-qr-type]')) {
      const next = target.dataset.cfQrType;
      if (!refs.forms[next] || next === state.qrType) return;
      state.qrType = next;
      setPressed('qrType', 'data-cf-qr-type', next);
      syncUi();
      refreshIndicator('wifiEnc');
      animatePreviewSwitch();
      renderNow();
      return;
    }

    if (target.matches('[data-cf-wifi-enc]')) {
      state.wifi.encryption = target.dataset.cfWifiEnc;
      setPressed('wifiEnc', 'data-cf-wifi-enc', state.wifi.encryption);
      renderNow();
      return;
    }

    if (target.matches('[data-cf-ecc]')) {
      if (state.qrLogo) return;
      state.ecc = target.dataset.cfEcc;
      setPressed('ecc', 'data-cf-ecc', state.ecc);
      renderNow();
      return;
    }

    if (target.matches('[data-cf-logo-size]')) {
      const next = target.dataset.cfLogoSize;
      if (!QR_LOGO_SIZES[next] || next === state.qrLogoSize) return;
      state.qrLogoSize = next;
      setPressed('logoSize', 'data-cf-logo-size', next);
      renderNow({ animatePreview: true });
      return;
    }

    if (target.matches('[data-cf-barcode-format]')) {
      const next = target.dataset.cfBarcodeFormat;
      if (!getBarcodeFormat(next) || next === state.barcodeFormat) return;
      state.barcodeFormat = next;
      setPressed('barcodeFormat', 'data-cf-barcode-format', next);
      syncBarcodeHint();
      animatePreviewSwitch();
      renderNow();
      return;
    }

    if (target.matches('[data-cf-palette]')) {
      const next = target.dataset.cfPalette;
      if (!PALETTES[next] || next === state.palette) return;
      state.palette = next;
      setPressed('palette', 'data-cf-palette', next);
      syncUi();
      renderNow({ animatePreview: true });
      return;
    }

    if (target.matches('[data-cf-png]')) {
      const next = Number(target.dataset.cfPng);
      if (!PNG_RESOLUTIONS.includes(next)) return;
      state.pngResolution = next;
      setPressed('pngRes', 'data-cf-png', String(next));
      return;
    }

    if (target.matches('[data-cf-toggle-password]')) {
      const visible = refs.wifiPassword.type === 'password';
      refs.wifiPassword.type = visible ? 'text' : 'password';
      refs.passwordToggle.textContent = visible ? '隐藏' : '显示';
      refs.passwordToggle.setAttribute('aria-pressed', String(visible));
      refs.passwordToggle.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
      return;
    }

    if (target.matches('[data-cf-clear]')) {
      clearCurrentInput();
      return;
    }
    if (target.matches('[data-cf-download]')) {
      handleDownload(target.dataset.cfDownload);
      return;
    }
    if (target.matches('[data-cf-copy]')) {
      handleCopyImage();
    }
  }, { signal });

  root.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    const field = target.dataset.cfField;
    switch (field) {
      case 'qr-text':
        state.qrText = target.value;
        updateCounts();
        queueRender();
        break;
      case 'wifi-ssid':
        state.wifi.ssid = target.value;
        syncClearButton();
        queueRender();
        break;
      case 'wifi-password':
        state.wifi.password = target.value;
        syncClearButton();
        queueRender();
        break;
      case 'vcard-name':
        state.vcard.name = target.value;
        syncClearButton();
        queueRender();
        break;
      case 'vcard-phone':
        state.vcard.phone = target.value;
        syncClearButton();
        queueRender();
        break;
      case 'vcard-org':
        state.vcard.org = target.value;
        syncClearButton();
        queueRender();
        break;
      case 'vcard-email':
        state.vcard.email = target.value;
        syncClearButton();
        queueRender();
        break;
      case 'barcode-text':
        state.barcodeText = target.value;
        updateCounts();
        queueRender();
        break;
      case 'custom-fg':
        state.customFg = target.value;
        queueRender();
        break;
      case 'custom-bg':
        state.customBg = target.value;
        queueRender();
        break;
      default:
        break;
    }
  }, { signal });

  root.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.dataset.cfField === 'wifi-hidden') {
      state.wifi.hidden = target.checked;
      syncClearButton();
      queueRender();
    } else if (target.dataset.cfField === 'qr-logo') {
      if (target.checked) state.eccBeforeLogo = state.ecc;
      state.qrLogo = target.checked;
      state.ecc = state.qrLogo ? 'H' : (state.eccBeforeLogo || 'M');
      setPressed('ecc', 'data-cf-ecc', state.ecc);
      syncLogoUi();
      refreshIndicator('ecc');
      if (state.qrLogo) refreshIndicator('logoSize');
      renderNow({ animatePreview: true });
    } else if (target.dataset.cfField === 'barcode-show-text') {
      state.barcodeShowText = target.checked;
      renderNow();
    }
  }, { signal });

  /* ---------- Resize & cleanup ---------- */

  let resizeObserver = null;
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => {
      if (resizeFrame || disposed) return;
      resizeFrame = window.requestAnimationFrame(() => {
        resizeFrame = 0;
        if (!disposed && lastResult) {
          // Redraw at the new container width without changing status.
          const colors = getColors();
          if (lastResult.kind === 'qr') {
            const info = drawQRToCanvas(refs.canvas, lastResult, colors, null, getLogoSpec());
            lastLogoInfo = info?.logo || null;
          } else drawBarcodeToCanvas(refs.canvas, lastResult, colors, {
            showText: state.barcodeShowText || RETAIL_BARCODES.has(lastResult.symbology),
            exportMode: false
          });
        }
      });
    });
    resizeObserver.observe(refs.stage);
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (renderTimer) window.clearTimeout(renderTimer);
    if (resizeFrame) window.cancelAnimationFrame(resizeFrame);
    if (copyFeedbackTimer) window.clearTimeout(copyFeedbackTimer);
    if (statusAnim) { try { statusAnim.cancel(); } catch {} }
    if (previewAnim) { try { previewAnim.cancel(); } catch {} }
    resizeObserver?.disconnect();
    controller.abort();
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
    objectUrls.clear();
    try { delete root.__codeForge; } catch {}
  }

  root.__codeForge = Object.freeze({
    snapshot: () => ({
      mode: state.mode,
      qrType: state.qrType,
      ecc: state.ecc,
      eccBeforeLogo: state.eccBeforeLogo,
      qrLogo: state.qrLogo,
      qrLogoSize: state.qrLogoSize,
      logoOptionsHidden: refs.logoOptions.hidden,
      eccDisabled: refs.eccButtons.map((button) => button.disabled),
      eccPressed: refs.eccButtons.filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.dataset.cfEcc),
      logoInfo: lastLogoInfo,
      svgExport: lastSvgExport,
      palette: state.palette,
      barcodeFormat: state.barcodeFormat,
      barcodeShowText: state.barcodeShowText,
      pngResolution: state.pngResolution,
      valid: Boolean(lastResult),
      kind: lastResult?.kind || null,
      qrVersion: lastResult?.kind === 'qr' ? lastResult.version : null,
      qrSize: lastResult?.kind === 'qr' ? lastResult.size : null,
      qrMask: lastResult?.kind === 'qr' ? lastResult.mask : null,
      qrByteLength: lastResult?.kind === 'qr' ? lastResult.byteLength : null,
      barcodeModuleCount: lastResult?.kind === 'barcode' ? lastResult.moduleCount : null,
      barcodeText: lastResult?.kind === 'barcode' ? lastResult.text : null,
      barcodeChecksum: lastResult?.kind === 'barcode' ? lastResult.checksum : null,
      barcodeCheckAdded: lastResult?.kind === 'barcode' ? lastResult.checkDigitAdded : false,
      error: lastError?.code || null,
      errorMessage: lastError?.message || '',
      idleMessage: lastIdleMessage,
      statusText: refs.statusText.textContent,
      contrastWarning,
      canvasWidth: refs.canvas.width,
      canvasHeight: refs.canvas.height,
      canvasCssWidth: refs.canvas.style.width,
      canvasHidden: refs.canvas.hidden,
      downloadDisabled: refs.downloadPng.disabled,
      clearDisabled: refs.clearBtn.disabled,
      infoText: refs.info.textContent,
      warningText: refs.warning.hidden ? '' : refs.warning.textContent,
      errorVisible: !refs.errors[state.mode].hidden,
      errorText: refs.errors[state.mode].textContent
    })
  });

  syncUi();
  updateCounts();
  syncClearButton();
  renderNow();

  return cleanup;
}