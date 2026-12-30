/* --------------------------------------------------------------------------
   Cabinet: 赛博名片 / 签名档生成器 (CARD_FORGE.EXE)
   Four canvas templates (terminal / ticket / badge / portrait), optional
   local avatar upload, live preview and 900×1200 PNG export. Entirely local:
   nothing typed or picked is uploaded or persisted.
   -------------------------------------------------------------------------- */

import { bindSegmented, createTimers, pulseStatus, randomInt, copyText } from './util.js';

export const id = 'card-forge';

export const CARD_WIDTH = 900;
export const CARD_HEIGHT = 1200;

export const TEMPLATES = Object.freeze([
  Object.freeze({ id: 'terminal', label: '终端' }),
  Object.freeze({ id: 'ticket', label: '票根' }),
  Object.freeze({ id: 'badge', label: '工牌' }),
  Object.freeze({ id: 'portrait', label: '立绘框' })
]);

const TEMPLATE_IDS = new Set(TEMPLATES.map((item) => item.id));

const SANS = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif';
const MONO = '"Cascadia Code", "SFMono-Regular", "JetBrains Mono", Consolas, "Microsoft YaHei", monospace';

const DEFAULTS = Object.freeze({
  template: 'terminal',
  nickname: '大肥鱼',
  status: '正在摸鱼，勿扰',
  tags: '赛博, 摸鱼, 糖果',
  kaomoji: '(๑•̀ㅂ•́)و✧'
});

const RANDOM_KITS = Object.freeze({
  nicknames: ['大肥鱼', '夜行猫猫头', '霓虹旅人', '糖豆枪手', '赛博柠檬', '午夜海盐', '像素幽灵', '深海信号'],
  statuses: ['正在摸鱼，勿扰', '今日电量 87%', '在霓虹里发呆', '等待一颗糖豆', '上线但不完全上线', '信号良好，随时开摆'],
  tags: ['赛博', '摸鱼', '糖果', '夜猫子', '社恐', '手速快', '正在充电', '隐藏款', '深海', '像素', '不听劝', '低电量'],
  kaomoji: ['(๑•̀ㅂ•́)و✧', '(￣▽￣)~*', '( •̀ ω •́ )✧', '(˘ω˘)', '(╯°□°）╯', '(｡•̀ᴗ-)✧', '(≧∇≦)ﾉ', 'φ(゜▽゜*)♪']
});

const TEMPLATE = `
  <div class="mod-cf">
    <div class="mod-cf-layout">
      <section class="mod-cf-controls" aria-label="名片内容">
        <div class="mod-cf-templates" role="group" aria-label="名片模板">
          <button type="button" class="mod-cf-tpl" data-cf-template="terminal" aria-pressed="true">终端</button>
          <button type="button" class="mod-cf-tpl" data-cf-template="ticket" aria-pressed="false">票根</button>
          <button type="button" class="mod-cf-tpl" data-cf-template="badge" aria-pressed="false">工牌</button>
          <button type="button" class="mod-cf-tpl" data-cf-template="portrait" aria-pressed="false">立绘框</button>
        </div>

        <div class="mod-cf-grid">
          <label class="mod-cf-field">
            <span>昵称</span>
            <input type="text" data-cf-nickname maxlength="18" autocomplete="off" spellcheck="false">
          </label>
          <label class="mod-cf-field">
            <span>状态</span>
            <input type="text" data-cf-status-input maxlength="36" autocomplete="off" spellcheck="false">
          </label>
          <label class="mod-cf-field mod-cf-field--wide">
            <span>标签（空格或逗号分隔，最多 4 个）</span>
            <input type="text" data-cf-tags maxlength="40" autocomplete="off" spellcheck="false">
          </label>
          <label class="mod-cf-field mod-cf-field--wide">
            <span>颜文字</span>
            <input type="text" data-cf-kaomoji maxlength="24" autocomplete="off" spellcheck="false">
          </label>
        </div>

        <div class="mod-cf-avatar-row">
          <label class="mod-cf-upload">
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-cf-avatar aria-label="上传本地头像">
            <span>上传头像（可选）</span>
          </label>
          <button type="button" class="mod-cf-btn mod-cf-btn--small" data-cf-avatar-clear disabled>移除头像</button>
          <span class="mod-cf-avatar-name" data-cf-avatar-name>默认使用大肥鱼立绘</span>
        </div>

        <div class="mod-cf-actions">
          <button type="button" class="mod-cf-btn mod-cf-btn--primary" data-cf-export>导出 PNG</button>
          <button type="button" class="mod-cf-btn" data-cf-random>随机整活</button>
          <button type="button" class="mod-cf-btn" data-cf-copy>复制签名</button>
        </div>
      </section>

      <section class="mod-cf-preview" aria-label="名片预览">
        <div class="mod-cf-canvas-wrap">
          <canvas class="mod-cf-canvas" data-cf-canvas width="${CARD_WIDTH}" height="${CARD_HEIGHT}" role="img" aria-label="赛博名片实时预览"></canvas>
        </div>
        <p class="mod-cf-note">900×1200 PNG · 纯本地绘制与导出，输入内容不会上传</p>
      </section>
    </div>

    <p class="mod-cf-status" data-cf-status role="status" aria-live="polite">选模板、填资料，右侧实时预览</p>
  </div>
`;

export function parseTags(value) {
  return String(value ?? '')
    .split(/[\s,，、;；]+/)
    .map((tag) => tag.trim().replace(/^#/, ''))
    .filter(Boolean)
    .slice(0, 4);
}

export function buildSignature({ nickname, status, tags, kaomoji } = {}) {
  const tagText = parseTags(tags).map((tag) => `#${tag}`).join(' ');
  return [String(nickname ?? '').trim(), String(status ?? '').trim(), tagText, String(kaomoji ?? '').trim()]
    .filter(Boolean)
    .join('\n');
}

export function cardSerial(seed) {
  let hash = 2166136261;
  const text = String(seed ?? 'LOOSECK');
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.codePointAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function setFont(ctx, weight, size, family = SANS) {
  ctx.font = `${weight} ${size}px ${family}`;
}

function fitFont(ctx, text, maxWidth, startSize, weight = 700, family = SANS, minSize = 24) {
  let size = startSize;
  setFont(ctx, weight, size, family);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    setFont(ctx, weight, size, family);
  }
  return size;
}

function truncateToWidth(ctx, text, maxWidth) {
  let value = String(text ?? '');
  if (ctx.measureText(value).width <= maxWidth) return value;
  const chars = Array.from(value);
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
  return `${chars.join('')}…`;
}

function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const raw = String(text ?? '');
  if (!raw) return [];
  const lines = [];
  let current = '';
  for (const ch of Array.from(raw)) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const next = current + ch;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current || lines.length === 0) lines.push(current);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = truncateToWidth(ctx, `${kept[maxLines - 1]}${lines[maxLines]}`, maxWidth);
    return kept;
  }
  return lines;
}

function drawWhale(ctx, cx, cy, scale, strokeColor, fillColor) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(-96, 6);
  ctx.bezierCurveTo(-88, -42, -44, -66, 4, -60);
  ctx.bezierCurveTo(40, -56, 64, -34, 74, -2);
  ctx.bezierCurveTo(94, -20, 114, -32, 140, -36);
  ctx.bezierCurveTo(134, -6, 122, 18, 102, 34);
  ctx.bezierCurveTo(110, 48, 116, 62, 118, 80);
  ctx.bezierCurveTo(90, 76, 68, 64, 52, 50);
  ctx.bezierCurveTo(24, 66, -18, 68, -50, 50);
  ctx.bezierCurveTo(-78, 34, -94, 22, -96, 6);
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // belly highlight
  ctx.beginPath();
  ctx.moveTo(-62, 34);
  ctx.bezierCurveTo(-28, 56, 24, 56, 54, 36);
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();

  // eye
  ctx.beginPath();
  ctx.arc(-40, -12, 8, 0, Math.PI * 2);
  ctx.fillStyle = strokeColor;
  ctx.fill();

  // spout
  ctx.beginPath();
  ctx.moveTo(-22, -60);
  ctx.quadraticCurveTo(-30, -84, -48, -88);
  ctx.moveTo(-16, -60);
  ctx.quadraticCurveTo(-8, -86, 12, -92);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function paintBackground(ctx, stops, angle = 150) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad) * CARD_WIDTH / 2;
  const dy = Math.sin(rad) * CARD_HEIGHT / 2;
  const grad = ctx.createLinearGradient(CARD_WIDTH / 2 - dx, CARD_HEIGHT / 2 - dy, CARD_WIDTH / 2 + dx, CARD_HEIGHT / 2 + dy);
  stops.forEach(([offset, color]) => grad.addColorStop(offset, color));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
}

function drawBarcode(ctx, seedText, x, y, w, h, color) {
  let seed = 0;
  for (const ch of String(seedText || 'LOOSECK')) seed = (Math.imul(seed, 31) + ch.codePointAt(0)) >>> 0;
  if (!seed) seed = 123456789;
  ctx.save();
  ctx.fillStyle = color;
  let cursor = x;
  while (cursor < x + w - 2) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const bar = 2 + (seed % 4);
    const gap = 2 + ((seed >>> 8) % 5);
    ctx.fillRect(cursor, y, Math.min(bar, x + w - cursor), h);
    cursor += bar + gap;
  }
  ctx.restore();
}

function drawPills(ctx, tags, options) {
  if (!tags.length) return options.y;
  const {
    x, y, maxWidth, height = 54, fontSize = 26, gap = 14, padX = 22,
    center = false, bg = 'rgba(197,139,255,0.14)', border = 'rgba(197,139,255,0.5)',
    color = '#f2f8fb', mono = true, radius = 12
  } = options;
  const family = mono ? MONO : SANS;
  setFont(ctx, 600, fontSize, family);
  const measured = tags.map((tag) => ({ tag, width: Math.ceil(ctx.measureText(tag).width) + padX * 2 }));
  const rows = [];
  let row = [];
  let rowWidth = 0;
  measured.forEach((item) => {
    const add = (row.length ? gap : 0) + item.width;
    if (row.length && rowWidth + add > maxWidth) {
      rows.push({ items: row, width: rowWidth });
      row = [item];
      rowWidth = item.width;
    } else {
      row.push(item);
      rowWidth += add;
    }
  });
  if (row.length) rows.push({ items: row, width: rowWidth });

  let cursorY = y;
  rows.forEach((line) => {
    let cursorX = center ? x + (maxWidth - line.width) / 2 : x;
    line.items.forEach((item) => {
      roundRect(ctx, cursorX, cursorY, item.width, height, radius);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.tag, cursorX + item.width / 2, cursorY + height / 2 + 1);
      cursorX += item.width + gap;
    });
    cursorY += height + gap;
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  return cursorY - gap;
}

function coverDraw(ctx, image, x, y, w, h) {
  if (!image || !image.width || !image.height) return;
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (image.width - sw) / 2;
  const sy = (image.height - sh) / 2;
  ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
}

function drawAvatar(ctx, image, x, y, w, h, radius, palette) {
  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  if (image) {
    ctx.fillStyle = palette.fallback;
    ctx.fillRect(x, y, w, h);
    coverDraw(ctx, image, x, y, w, h);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, palette.bgA);
    grad.addColorStop(1, palette.bgB);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    // faint halo rings
    ctx.strokeStyle = palette.halo;
    ctx.lineWidth = 2;
    for (let r = Math.min(w, h) * 0.26; r <= Math.min(w, h) * 0.58; r += Math.min(w, h) * 0.1) {
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawWhale(ctx, x + w / 2 - w * 0.02, y + h * 0.54, Math.min(w / 250, h / 230), palette.whaleStroke, palette.whaleFill);
  }
  ctx.restore();
  roundRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = palette.lineWidth || 4;
  ctx.stroke();
}

/* ---------------- Templates ---------------- */

function drawTerminal(ctx, data) {
  const { nickname, status, tags, kaomoji, avatarImage, serial } = data;
  paintBackground(ctx, [[0, '#050b16'], [0.55, '#091529'], [1, '#06111f']], 150);

  // grid
  ctx.save();
  ctx.strokeStyle = 'rgba(116, 255, 208, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= CARD_WIDTH; x += 60) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CARD_HEIGHT); ctx.stroke();
  }
  for (let y = 0; y <= CARD_HEIGHT; y += 60) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CARD_WIDTH, y); ctx.stroke();
  }
  ctx.restore();

  // outer frame + corner brackets
  roundRect(ctx, 26, 26, 848, 1148, 34);
  ctx.fillStyle = 'rgba(7, 16, 30, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(116, 255, 208, 0.46)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.strokeStyle = '#74ffd0';
  ctx.lineWidth = 6;
  const corners = [[50, 100, 1, 1], [850, 100, -1, 1], [50, 1100, 1, -1], [850, 1100, -1, -1]];
  corners.forEach(([cx, cy, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 44, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * 44);
    ctx.stroke();
  });

  // window bar
  [['#ff6b81', 66], ['#ffd166', 96], ['#74ffd0', 126]].forEach(([color, cx]) => {
    ctx.beginPath();
    ctx.arc(cx, 78, 9, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  });
  setFont(ctx, 600, 20, MONO);
  ctx.fillStyle = 'rgba(116, 255, 208, 0.8)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('LOOSECK://CARD_FORGE — TERMINAL', 850, 79);
  ctx.strokeStyle = 'rgba(116, 255, 208, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(56, 118); ctx.lineTo(844, 118); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // whoami
  setFont(ctx, 600, 25, MONO);
  ctx.fillStyle = 'rgba(116, 255, 208, 0.86)';
  ctx.fillText('> whoami', 74, 192);
  const nickSize = fitFont(ctx, nickname || '匿名大肥鱼', 750, 104, 800, SANS, 42);
  setFont(ctx, 800, nickSize, SANS);
  ctx.save();
  ctx.shadowColor = 'rgba(116, 255, 208, 0.34)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#f2f8fb';
  ctx.fillText(nickname || '匿名大肥鱼', 72, 316);
  ctx.restore();

  // status
  setFont(ctx, 600, 23, MONO);
  ctx.fillStyle = 'rgba(116, 255, 208, 0.82)';
  ctx.fillText('> status', 74, 396);
  setFont(ctx, 500, 36, SANS);
  ctx.fillStyle = '#b9c7d6';
  const statusLines = wrapLines(ctx, status || '暂时没有状态', 752, 2);
  let cursorY = 458;
  statusLines.forEach((line) => {
    ctx.fillText(line, 72, cursorY);
    cursorY += 48;
  });

  // tags
  const tagsY = Math.max(cursorY + 54, 600);
  setFont(ctx, 600, 23, MONO);
  ctx.fillStyle = 'rgba(116, 255, 208, 0.82)';
  ctx.fillText('> tags --list', 74, tagsY);
  drawPills(ctx, tags.length ? tags : ['未设置标签'], {
    x: 72, y: tagsY + 30, maxWidth: 756, height: 56, fontSize: 25, gap: 14, padX: 20,
    bg: 'rgba(116,255,208,0.1)', border: 'rgba(116,255,208,0.46)', color: '#c9fff1', mono: true, radius: 10
  });

  // signature row with avatar chip
  const sigTop = 846;
  ctx.strokeStyle = 'rgba(116, 255, 208, 0.18)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(72, sigTop); ctx.lineTo(828, sigTop); ctx.stroke();
  ctx.setLineDash([]);
  setFont(ctx, 600, 21, MONO);
  ctx.fillStyle = 'rgba(116, 255, 208, 0.76)';
  ctx.fillText('> signature', 74, sigTop + 44);
  if (kaomoji) {
    const size = fitFont(ctx, kaomoji, 700, 58, 700, MONO, 34);
    setFont(ctx, 700, size, MONO);
    ctx.fillStyle = '#74ffd0';
    ctx.textAlign = 'center';
    ctx.fillText(kaomoji, 450, sigTop + 118);
    ctx.textAlign = 'left';
  }
  // avatar chip (shows uploaded photo or whale)
  drawAvatar(ctx, avatarImage, 700, sigTop + 56, 108, 108, 24, {
    fallback: '#102437', bgA: '#0e2a3a', bgB: '#1d1235', halo: 'rgba(116,255,208,0.22)',
    whaleStroke: '#74ffd0', whaleFill: 'rgba(116,255,208,0.12)', border: 'rgba(116,255,208,0.45)', lineWidth: 3
  });

  // footer barcode
  ctx.strokeStyle = 'rgba(116, 255, 208, 0.2)';
  ctx.beginPath(); ctx.moveTo(56, 1040); ctx.lineTo(844, 1040); ctx.stroke();
  drawBarcode(ctx, `${nickname}|${serial}`, 74, 1070, 330, 66, 'rgba(242,248,251,0.78)');
  setFont(ctx, 600, 21, MONO);
  ctx.fillStyle = 'rgba(116, 255, 208, 0.82)';
  ctx.textAlign = 'right';
  ctx.fillText(`ID // ${serial}`, 826, 1094);
  ctx.fillStyle = 'rgba(129, 148, 169, 0.9)';
  setFont(ctx, 500, 18, MONO);
  ctx.fillText('LOCAL BUILD · LOOSECK', 826, 1128);
  ctx.textAlign = 'left';

  // scanlines
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 4; y < CARD_HEIGHT; y += 6) ctx.fillRect(28, y, 844, 2);
  ctx.restore();
}

function drawTicket(ctx, data) {
  const { nickname, status, tags, kaomoji, avatarImage, serial } = data;
  paintBackground(ctx, [[0, '#170b30'], [0.5, '#2a1145'], [1, '#150c2c']], 145);

  // main radial glow
  const glow = ctx.createRadialGradient(720, 140, 20, 720, 140, 520);
  glow.addColorStop(0, 'rgba(255, 107, 214, 0.24)');
  glow.addColorStop(1, 'rgba(255, 107, 214, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // border
  roundRect(ctx, 28, 28, 844, 1144, 42);
  ctx.fillStyle = 'rgba(13, 9, 30, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 107, 214, 0.62)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // header
  setFont(ctx, 700, 20, MONO);
  ctx.fillStyle = 'rgba(255, 134, 221, 0.9)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LOOSECK PRESENTS  //  ADMIT ONE', 450, 98);

  // big side text
  ctx.save();
  ctx.translate(74, 600);
  ctx.rotate(-Math.PI / 2);
  setFont(ctx, 600, 18, MONO);
  ctx.fillStyle = 'rgba(197, 139, 255, 0.46)';
  ctx.textAlign = 'center';
  ctx.fillText(`SEAT ${serial.slice(0, 2)} · ROW ${serial.slice(2, 4)} · CYBER ADMIT`, 0, 0);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // nickname
  const nickSize = fitFont(ctx, nickname || '匿名大肥鱼', 720, 106, 800, SANS, 42);
  setFont(ctx, 800, nickSize, SANS);
  ctx.save();
  ctx.shadowColor = 'rgba(255, 107, 214, 0.38)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#fff4fb';
  ctx.fillText(nickname || '匿名大肥鱼', 460, 320);
  ctx.restore();

  // status
  setFont(ctx, 500, 36, SANS);
  ctx.fillStyle = '#d7c5eb';
  const statusLines = wrapLines(ctx, status || '暂时没有状态', 700, 2);
  let sy = 400;
  statusLines.forEach((line) => { ctx.fillText(line, 460, sy); sy += 46; });

  // divider with stars
  const divY = Math.max(sy + 26, 520);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(100, divY); ctx.lineTo(390, divY); ctx.moveTo(530, divY); ctx.lineTo(820, divY); ctx.stroke();
  ctx.fillStyle = 'rgba(255, 134, 221, 0.8)';
  setFont(ctx, 700, 24, MONO);
  ctx.fillText('✦', 460, divY + 8);

  // tags
  drawPills(ctx, tags.length ? tags : ['未设置标签'], {
    x: 100, y: divY + 46, maxWidth: 720, height: 58, fontSize: 26, gap: 16, padX: 22, center: true,
    bg: 'rgba(255,107,214,0.12)', border: 'rgba(255,107,214,0.48)', color: '#ffe4fb', mono: false, radius: 29
  });

  // avatar mini circle + kaomoji
  if (kaomoji) {
    const size = fitFont(ctx, kaomoji, 640, 62, 700, MONO, 36);
    setFont(ctx, 700, size, MONO);
    ctx.fillStyle = '#74ffd0';
    ctx.fillText(kaomoji, 460, 790);
  }
  drawAvatar(ctx, avatarImage, 758, 54, 76, 76, 38, {
    fallback: '#2b1447', bgA: '#2a1747', bgB: '#0e2436', halo: 'rgba(255,107,214,0.24)',
    whaleStroke: '#ff86dd', whaleFill: 'rgba(255,107,214,0.14)', border: 'rgba(255,107,214,0.56)', lineWidth: 3
  });

  // perforation tear line at y=900
  const tearY = 900;
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(52, tearY); ctx.lineTo(848, tearY); ctx.stroke();
  ctx.restore();
  // notch semicircles
  [[28, tearY, 1], [872, tearY, -1]].forEach(([nx, ny, dir]) => {
    ctx.beginPath();
    ctx.arc(nx, ny, 26, -Math.PI / 2, Math.PI / 2, dir < 0);
    ctx.fillStyle = '#0a0e1c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 107, 214, 0.62)';
    ctx.lineWidth = 4;
    ctx.stroke();
  });

  // stub
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  drawBarcode(ctx, `${nickname}|${serial}`, 84, 980, 360, 86, 'rgba(255, 244, 251, 0.82)');
  setFont(ctx, 700, 26, MONO);
  ctx.fillStyle = '#ff86dd';
  ctx.fillText(`NO. ${serial}`, 492, 1010);
  setFont(ctx, 500, 24, SANS);
  ctx.fillStyle = '#b9a8d4';
  ctx.fillText('赛博入场券 · 不设找零', 492, 1052);
  setFont(ctx, 600, 18, MONO);
  ctx.fillStyle = 'rgba(129, 148, 169, 0.88)';
  ctx.fillText('GENERATED LOCALLY · LOOSECK', 84, 1128);
  ctx.textAlign = 'center';
}

function drawBadge(ctx, data) {
  const { nickname, status, tags, kaomoji, avatarImage, serial } = data;
  paintBackground(ctx, [[0, '#eef6ff'], [0.55, '#d6e9fb'], [1, '#bcd7f2']], 155);

  // subtle dot grid
  ctx.fillStyle = 'rgba(23, 79, 140, 0.08)';
  for (let y = 24; y < CARD_HEIGHT; y += 28) {
    for (let x = 24 + ((Math.floor(y / 28) % 2) * 14); x < CARD_WIDTH; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // card frame
  roundRect(ctx, 30, 30, 840, 1140, 48);
  ctx.strokeStyle = 'rgba(31, 108, 207, 0.55)';
  ctx.lineWidth = 5;
  ctx.stroke();

  // lanyard slot
  roundRect(ctx, 382, 62, 136, 30, 15);
  ctx.fillStyle = '#0a1a33';
  ctx.fill();
  roundRect(ctx, 393, 68, 114, 14, 7);
  ctx.fillStyle = '#d6e9fb';
  ctx.fill();

  // header band
  setFont(ctx, 700, 22, MONO);
  ctx.fillStyle = '#1f5aa6';
  ctx.textAlign = 'left';
  ctx.fillText('LOOSECK // STAFF PASS', 76, 152);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1f8f9f';
  ctx.fillText('CYBER ID', 824, 152);
  ctx.strokeStyle = 'rgba(31, 90, 166, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(78, 176); ctx.lineTo(822, 176); ctx.stroke();

  // portrait box
  drawAvatar(ctx, avatarImage, 286, 218, 328, 372, 26, {
    fallback: '#c9def6', bgA: '#c4e6ff', bgB: '#d9c8ff', halo: 'rgba(31,108,207,0.18)',
    whaleStroke: '#1a66c4', whaleFill: 'rgba(31, 130, 255, 0.14)', border: '#ffffff', lineWidth: 8
  });
  roundRect(ctx, 286, 218, 328, 372, 26);
  ctx.strokeStyle = 'rgba(31, 108, 207, 0.42)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // nickname
  ctx.textAlign = 'center';
  const nickSize = fitFont(ctx, nickname || '匿名大肥鱼', 720, 82, 800, SANS, 38);
  setFont(ctx, 800, nickSize, SANS);
  ctx.fillStyle = '#0a2040';
  ctx.fillText(nickname || '匿名大肥鱼', 450, 704);

  // status
  setFont(ctx, 500, 34, SANS);
  ctx.fillStyle = '#24527f';
  const statusLines = wrapLines(ctx, status || '暂时没有状态', 700, 2);
  let sy = 764;
  statusLines.forEach((line) => { ctx.fillText(line, 450, sy); sy += 44; });

  // tags
  drawPills(ctx, tags.length ? tags : ['未设置标签'], {
    x: 100, y: Math.max(sy + 14, 840), maxWidth: 700, height: 52, fontSize: 24, gap: 12, padX: 18, center: true,
    bg: 'rgba(15, 42, 78, 0.92)', border: 'rgba(15, 42, 78, 0.92)', color: '#eaf6ff', mono: false, radius: 12
  });

  // kaomoji
  if (kaomoji) {
    const size = fitFont(ctx, kaomoji, 660, 46, 700, MONO, 28);
    setFont(ctx, 700, size, MONO);
    ctx.fillStyle = '#12598b';
    ctx.fillText(kaomoji, 450, 1002);
  }

  // bottom band clipped to the card frame so exported corners stay clean
  ctx.save();
  roundRect(ctx, 30, 30, 840, 1140, 48);
  ctx.clip();
  const band = ctx.createLinearGradient(30, 1050, 870, 1200);
  band.addColorStop(0, '#1768d1');
  band.addColorStop(1, '#20c8b4');
  ctx.fillStyle = band;
  ctx.fillRect(30, 1050, 840, 150);
  ctx.restore();

  setFont(ctx, 700, 22, MONO);
  ctx.fillStyle = '#f4fbff';
  ctx.textAlign = 'left';
  ctx.fillText(`ID // ${serial}`, 80, 1122);
  ctx.textAlign = 'right';
  ctx.fillText('VALID FOREVER', 820, 1122);
  ctx.textAlign = 'center';
}

function drawPortrait(ctx, data) {
  const { nickname, status, tags, kaomoji, avatarImage, serial } = data;
  paintBackground(ctx, [[0, '#120a26'], [0.5, '#1d1038'], [1, '#0b1226']], 160);

  const glow = ctx.createRadialGradient(450, 430, 40, 450, 430, 560);
  glow.addColorStop(0, 'rgba(197, 139, 255, 0.24)');
  glow.addColorStop(1, 'rgba(197, 139, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // star dots
  for (let i = 0; i < 46; i += 1) {
    const sx = 58 + ((i * 137) % 784);
    const sy = 58 + ((i * 211) % 1084);
    const r = 1.2 + (i % 3) * 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116,255,208,0.45)' : 'rgba(255,255,255,0.28)';
    ctx.fill();
  }

  // ornate frame
  roundRect(ctx, 40, 40, 820, 1120, 44);
  ctx.fillStyle = 'rgba(9, 7, 22, 0.68)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(197, 139, 255, 0.66)';
  ctx.lineWidth = 5;
  ctx.stroke();
  roundRect(ctx, 58, 58, 784, 1084, 34);
  ctx.strokeStyle = 'rgba(116, 255, 208, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // corner ornaments
  ctx.strokeStyle = '#74ffd0';
  ctx.lineWidth = 6;
  [[70, 70, 1, 1], [830, 70, -1, 1], [70, 1130, 1, -1], [830, 1130, -1, -1]].forEach(([cx, cy, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 54, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * 54);
    ctx.stroke();
  });

  // avatar window
  const px = 96;
  const py = 96;
  const pw = 708;
  const ph = 678;
  ctx.save();
  roundRect(ctx, px, py, pw, ph, 28);
  ctx.clip();
  if (avatarImage) {
    ctx.fillStyle = '#1a1233';
    ctx.fillRect(px, py, pw, ph);
    coverDraw(ctx, avatarImage, px, py, pw, ph);
  } else {
    const grad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    grad.addColorStop(0, '#24164a');
    grad.addColorStop(0.55, '#12233f');
    grad.addColorStop(1, '#1a1235');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, pw, ph);
    // halo rings
    ctx.strokeStyle = 'rgba(197, 139, 255, 0.24)';
    ctx.lineWidth = 2;
    for (let r = 150; r <= 360; r += 52) {
      ctx.beginPath();
      ctx.arc(450, 420, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawWhale(ctx, 442, 430, 1.75, '#c58bff', 'rgba(197, 139, 255, 0.14)');
    // little bubbles
    ctx.strokeStyle = 'rgba(116, 255, 208, 0.5)';
    ctx.lineWidth = 3;
    [[220, 250, 12], [258, 210, 7], [690, 300, 9], [660, 264, 5], [236, 560, 6]].forEach(([bx, by, br]) => {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  // bottom fade for text
  const fade = ctx.createLinearGradient(0, py + ph - 210, 0, py + ph);
  fade.addColorStop(0, 'rgba(5, 8, 20, 0)');
  fade.addColorStop(1, 'rgba(5, 8, 20, 0.82)');
  ctx.fillStyle = fade;
  ctx.fillRect(px, py + ph - 210, pw, 210);
  ctx.restore();

  roundRect(ctx, px, py, pw, ph, 28);
  ctx.strokeStyle = 'rgba(197, 139, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // caption plate
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const nickSize = fitFont(ctx, nickname || '匿名大肥鱼', 700, 82, 800, SANS, 38);
  setFont(ctx, 800, nickSize, SANS);
  ctx.save();
  ctx.shadowColor = 'rgba(197, 139, 255, 0.5)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#f6f1ff';
  ctx.fillText(nickname || '匿名大肥鱼', 450, 858);
  ctx.restore();

  setFont(ctx, 500, 33, SANS);
  ctx.fillStyle = '#c9b8e6';
  const statusLines = wrapLines(ctx, status || '暂时没有状态', 690, 2);
  let sy = 912;
  statusLines.forEach((line) => { ctx.fillText(line, 450, sy); sy += 42; });

  drawPills(ctx, tags.length ? tags : ['未设置标签'], {
    x: 100, y: Math.max(sy - 4, 940), maxWidth: 700, height: 50, fontSize: 24, gap: 12, padX: 18, center: true,
    bg: 'rgba(197,139,255,0.14)', border: 'rgba(197,139,255,0.48)', color: '#f0e6ff', mono: false, radius: 25
  });

  if (kaomoji) {
    const size = fitFont(ctx, kaomoji, 620, 48, 700, MONO, 28);
    setFont(ctx, 700, size, MONO);
    ctx.fillStyle = '#74ffd0';
    ctx.fillText(kaomoji, 450, 1076);
  }
  setFont(ctx, 600, 16, MONO);
  ctx.fillStyle = 'rgba(129, 148, 169, 0.78)';
  ctx.fillText(`LOOSECK // PROFILE · ${serial}`, 450, 1128);
  ctx.textAlign = 'left';
}

function pickTemplate(id) {
  return TEMPLATE_IDS.has(id) ? id : 'terminal';
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-cf');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const tplButtons = Array.from(root.querySelectorAll('[data-cf-template]'));
  const tplSegment = bindSegmented(root.querySelector('.mod-cf-templates'), tplButtons, { signal });
  const nickInput = root.querySelector('[data-cf-nickname]');
  const statusInput = root.querySelector('[data-cf-status-input]');
  const tagsInput = root.querySelector('[data-cf-tags]');
  const kaomojiInput = root.querySelector('[data-cf-kaomoji]');
  const avatarInput = root.querySelector('[data-cf-avatar]');
  const avatarClear = root.querySelector('[data-cf-avatar-clear]');
  const avatarName = root.querySelector('[data-cf-avatar-name]');
  const exportBtn = root.querySelector('[data-cf-export]');
  const randomBtn = root.querySelector('[data-cf-random]');
  const copyBtn = root.querySelector('[data-cf-copy]');
  const statusEl = root.querySelector('[data-cf-status]');
  const canvas = root.querySelector('[data-cf-canvas]');
  const ctx = canvas ? canvas.getContext('2d') : null;
  if (!ctx) return () => {};

  let template = DEFAULTS.template;
  let avatarUrl = '';
  let avatarImage = null;
  let renderQueued = 0;

  function setStatus(text, tone = 'idle') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
    pulseStatus(statusEl);
  }

  function readForm() {
    return {
      template,
      nickname: nickInput.value.trim(),
      status: statusInput.value.trim(),
      tags: parseTags(tagsInput.value),
      kaomoji: kaomojiInput.value.trim(),
      avatarImage,
      serial: cardSerial(`${template}|${nickInput.value}|${statusInput.value}`)
    };
  }

  function renderNow() {
    if (renderQueued) {
      window.cancelAnimationFrame(renderQueued);
      renderQueued = 0;
    }
    if (abort.signal.aborted) return;
    const data = readForm();
    ctx.save();
    ctx.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
    if (data.template === 'ticket') drawTicket(ctx, data);
    else if (data.template === 'badge') drawBadge(ctx, data);
    else if (data.template === 'portrait') drawPortrait(ctx, data);
    else drawTerminal(ctx, data);
    ctx.restore();
    root.dataset.template = data.template;
    canvas.dataset.template = data.template;
  }

  function scheduleRender() {
    if (renderQueued) return;
    renderQueued = window.requestAnimationFrame(() => {
      renderQueued = 0;
      renderNow();
    });
  }

  function syncTemplateButtons() {
    tplButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.cfTemplate === template)));
    root.dataset.template = template;
    if (tplSegment) tplSegment.move();
  }

  function revokeAvatar() {
    if (avatarUrl) {
      URL.revokeObjectURL(avatarUrl);
      avatarUrl = '';
    }
  }

  function clearAvatar(updateStatus = true) {
    revokeAvatar();
    avatarImage = null;
    avatarClear.disabled = true;
    avatarName.textContent = '默认使用大肥鱼立绘';
    if (updateStatus) setStatus('已移除头像，恢复默认大肥鱼立绘', 'idle');
    renderNow();
  }

  function randomKit() {
    const pick = (list) => list[randomInt(list.length)];
    const nickname = pick(RANDOM_KITS.nicknames);
    const status = pick(RANDOM_KITS.statuses);
    const shuffled = [...RANDOM_KITS.tags];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    nickInput.value = nickname;
    statusInput.value = status;
    tagsInput.value = shuffled.slice(0, 2 + randomInt(2)).join(', ');
    kaomojiInput.value = pick(RANDOM_KITS.kaomoji);
    template = TEMPLATES[randomInt(TEMPLATES.length)].id;
    syncTemplateButtons();
    renderNow();
    setStatus('随机灵感已装填，可继续手动微调', 'ok');
    sound('toggleOn');
  }

  // Initial defaults
  nickInput.value = DEFAULTS.nickname;
  statusInput.value = DEFAULTS.status;
  tagsInput.value = DEFAULTS.tags;
  kaomojiInput.value = DEFAULTS.kaomoji;

  tplButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      template = pickTemplate(btn.dataset.cfTemplate);
      syncTemplateButtons();
      renderNow();
    }, { signal });
  });

  [nickInput, statusInput, tagsInput, kaomojiInput].forEach((input) => {
    input.addEventListener('input', scheduleRender, { signal });
  });

  avatarInput.addEventListener('change', () => {
    const file = avatarInput.files && avatarInput.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      avatarInput.value = '';
      setStatus('请选择图片文件（PNG / JPG / WebP / GIF）', 'error');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      avatarInput.value = '';
      setStatus('图片超过 8MB，请先压缩后再上传', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      if (abort.signal.aborted) {
        URL.revokeObjectURL(url);
        return;
      }
      revokeAvatar();
      avatarUrl = url;
      avatarImage = image;
      avatarInput.value = '';
      avatarClear.disabled = false;
      avatarName.textContent = `已载入 ${file.name}`;
      renderNow();
      setStatus(`头像已载入：${file.name}（仅保留在当前页面）`, 'ok');
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      avatarInput.value = '';
      setStatus('头像读取失败，请换一张图片试试', 'error');
    };
    image.src = url;
  }, { signal });

  avatarClear.addEventListener('click', () => clearAvatar(true), { signal });

  exportBtn.addEventListener('click', () => {
    renderNow();
    try {
      canvas.toBlob((blob) => {
        if (abort.signal.aborted) return;
        if (!blob) {
          setStatus('导出失败：当前浏览器无法生成 PNG', 'error');
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `looseck-card-${template}-${Date.now()}.png`;
        link.rel = 'noopener';
        document.body.append(link);
        link.click();
        link.remove();
        timers.set(() => URL.revokeObjectURL(url), 2500);
        setStatus('已导出 PNG 图片', 'ok');
        sound('copyOk');
      }, 'image/png');
    } catch {
      setStatus('导出失败：当前浏览器无法生成 PNG', 'error');
    }
  }, { signal });

  randomBtn.addEventListener('click', randomKit, { signal });

  copyBtn.addEventListener('click', async () => {
    const text = buildSignature({
      nickname: nickInput.value,
      status: statusInput.value,
      tags: tagsInput.value,
      kaomoji: kaomojiInput.value
    });
    if (!text) {
      setStatus('先填一点内容再复制签名', 'error');
      return;
    }
    const ok = await copyText(text);
    setStatus(ok ? '已复制签名文案' : '复制失败，请手动复制', ok ? 'ok' : 'error');
    if (ok) sound('copyOk');
  }, { signal });

  syncTemplateButtons();
  renderNow();

  return () => {
    abort.abort();
    timers.clear();
    if (renderQueued) window.cancelAnimationFrame(renderQueued);
    revokeAvatar();
    host.replaceChildren();
  };
}
