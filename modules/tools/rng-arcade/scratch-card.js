/* --------------------------------------------------------------------------
   Cabinet: 电子刮刮乐 (SCRATCH_CARD.EXE)
   A canvas coating you scratch with pointer / finger. Progress is tracked on
   a lightweight coverage mask; once ~55% is scratched the prize reveals.
   Every outcome is local entertainment only.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON } from '../../../shared/storage.js';
import { createTimers, pulseStatus, randomInt, prefersReducedMotion, copyText } from './util.js';

export const id = 'scratch-card';

export const AUTO_REVEAL_COVERAGE = 0.55;
export const MASK_COLS = 60;
export const MASK_ROWS = 38;

const STATS_KEY = 'mod-rng-scratch-stats-v1';

export const PRIZES = Object.freeze([
  Object.freeze({ id: 'thanks', weight: 45, label: '谢谢参与', sub: '这次差一点点，手气正在加载中', tone: 'plain', share: '刮开是「谢谢参与」，但快乐白嫖到了' }),
  Object.freeze({ id: 'again', weight: 22, label: '再来一张', sub: '免费续杯一次，下一张说不定就中了', tone: 'again', share: '刮出「再来一张」，命运让我再刮一次' }),
  Object.freeze({ id: 'win', weight: 23, label: '中奖啦', sub: '虚拟糖豆奖券 ×1 · 纯娱乐不兑奖', tone: 'win', share: '刮出「中奖啦」，虚拟糖豆奖券 +1' }),
  Object.freeze({ id: 'whale', weight: 10, label: '大肥鱼彩蛋', sub: '隐藏款！捕捉到一只圆滚滚的大肥鱼', tone: 'egg', share: '刮出隐藏款「大肥鱼彩蛋」，今天的欧气被大肥鱼承包了' })
]);

const PRIZE_TOTAL = PRIZES.reduce((sum, prize) => sum + prize.weight, 0);

export function pickPrizeIndex(roll = randomInt(PRIZE_TOTAL)) {
  const value = ((Number(roll) % PRIZE_TOTAL) + PRIZE_TOTAL) % PRIZE_TOTAL;
  let acc = 0;
  for (let i = 0; i < PRIZES.length; i += 1) {
    acc += PRIZES[i].weight;
    if (value < acc) return i;
  }
  return PRIZES.length - 1;
}

export function createScratchMask(cols = MASK_COLS, rows = MASK_ROWS) {
  return { cols, rows, cells: new Uint8Array(cols * rows), hit: 0, total: cols * rows };
}

export function markScratchCircle(mask, x, y, width, height, radius) {
  if (!mask || width <= 0 || height <= 0 || radius <= 0) return 0;
  const cw = width / mask.cols;
  const ch = height / mask.rows;
  const gx = x / cw;
  const gy = y / ch;
  const rx = Math.max(0.5, radius / cw);
  const ry = Math.max(0.5, radius / ch);
  const minCol = Math.max(0, Math.floor(gx - rx));
  const maxCol = Math.min(mask.cols - 1, Math.ceil(gx + rx));
  const minRow = Math.max(0, Math.floor(gy - ry));
  const maxRow = Math.min(mask.rows - 1, Math.ceil(gy + ry));
  let marked = 0;
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      const dx = (col + 0.5 - gx) / rx;
      const dy = (row + 0.5 - gy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const index = row * mask.cols + col;
      if (mask.cells[index]) continue;
      mask.cells[index] = 1;
      mask.hit += 1;
      marked += 1;
    }
  }
  return marked;
}

export function markScratchLine(mask, x0, y0, x1, y1, width, height, radius) {
  const distance = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(distance / Math.max(2, radius * 0.42)));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    markScratchCircle(mask, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, width, height, radius);
  }
}

export function scratchCoverage(mask) {
  if (!mask || !mask.total) return 0;
  return Math.min(1, mask.hit / mask.total);
}

const TEMPLATE = `
  <div class="mod-sc">
    <div class="mod-sc-bar">
      <p class="mod-sc-status" data-sc-status role="status" aria-live="polite">按住涂层来回刮开，刮开一半以上自动揭晓</p>
      <span class="mod-sc-stats" data-sc-stats>已刮 0 张 · 彩蛋 0 次</span>
    </div>

    <div class="mod-sc-stage">
      <div class="mod-sc-card" data-sc-card>
        <div class="mod-sc-prize" data-sc-prize data-tone="plain">
          <span class="mod-sc-prize__kicker">LOOSECK LUCKY TICKET</span>
          <span class="mod-sc-prize__fish" aria-hidden="true">
            <svg viewBox="0 0 120 70" fill="none"><path d="M12 40c6-17 22-27 40-27 15 0 27 6 34 18 5-6 12-10 21-12-1 9-4 16-10 21 5 4 9 8 12 14-10 1-18-1-25-6-9 8-21 12-36 12-20 0-34-8-36-20Z" fill="rgba(116,255,208,0.12)" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="42" cy="32" r="3.2" fill="currentColor"/><path d="M18 25c2-7 2-12 0-18M30 20c3-5 4-10 3-15" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
          </span>
          <strong class="mod-sc-prize__title" data-sc-title>刮开看看</strong>
          <span class="mod-sc-prize__sub" data-sc-sub>按住涂层来回刮开</span>
          <span class="mod-sc-prize__serial" data-sc-serial>NO.TB-0000</span>
        </div>
        <canvas class="mod-sc-canvas" data-sc-canvas role="img" aria-label="可刮开的银色涂层，按住并拖动即可刮开"></canvas>
        <div class="mod-sc-burst" data-sc-burst aria-hidden="true"></div>
      </div>
    </div>

    <div class="mod-sc-progress">
      <span>刮开进度</span>
      <div class="mod-sc-meter" aria-hidden="true"><i data-sc-meter></i></div>
      <span class="mod-sc-progress__num" data-sc-progress>0%</span>
    </div>

    <div class="mod-sc-actions">
      <button type="button" class="mod-sc-btn mod-sc-btn--primary" data-sc-new>换一张</button>
      <button type="button" class="mod-sc-btn" data-sc-reveal>直接揭晓</button>
      <button type="button" class="mod-sc-btn" data-sc-save disabled>保存卡片</button>
      <button type="button" class="mod-sc-btn" data-sc-share disabled>复制文案</button>
    </div>

    <p class="mod-sc-note">纯娱乐刮刮乐，不涉及真实奖品或金钱；随机、涂层与统计全部在本机完成。</p>
  </div>
`;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function readStats() {
  const raw = readJSON(STATS_KEY, null);
  const played = raw && Number.isFinite(Number(raw.played)) ? Math.max(0, Math.floor(Number(raw.played))) : 0;
  const egg = raw && Number.isFinite(Number(raw.egg)) ? Math.max(0, Math.floor(Number(raw.egg))) : 0;
  return { played, egg };
}

function formatSerial() {
  return `NO.TB-${String(randomInt(10000)).padStart(4, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoating(ctx, width, height) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);

  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, '#c9d7e8');
  base.addColorStop(0.32, '#f2f7fd');
  base.addColorStop(0.54, '#b7c8dd');
  base.addColorStop(0.78, '#e7d9fb');
  base.addColorStop(1, '#9fb5cf');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // Diagonal metallic sheen bands.
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.36);
  for (let x = -width * 1.2; x < width * 1.2; x += 34) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, -height, 10, height * 2);
  }
  ctx.restore();

  // Scattered dots and crosses for a scratch-card texture.
  ctx.fillStyle = 'rgba(25,45,72,0.18)';
  for (let y = 16; y < height; y += 24) {
    for (let x = 16 + ((Math.floor(y / 24) % 2) * 12); x < width; x += 24) {
      ctx.beginPath();
      ctx.arc(x, y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Repeating watermark text.
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.18);
  ctx.font = '800 17px "Cascadia Code", "SFMono-Regular", Consolas, monospace';
  ctx.fillStyle = 'rgba(20, 42, 66, 0.16)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let row = -3; row <= 3; row += 1) {
    const offset = row % 2 === 0 ? 0 : 62;
    for (let col = -3; col <= 3; col += 1) {
      ctx.fillText('SCRATCH // 大肥鱼', col * 124 + offset, row * 46);
    }
  }
  ctx.restore();

  // Center hint pill.
  const pillW = Math.min(260, width * 0.6);
  const pillH = 58;
  const px = (width - pillW) / 2;
  const py = (height - pillH) / 2;
  ctx.shadowColor = 'rgba(10, 20, 40, 0.28)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, px, py, pillW, pillH, 18);
  ctx.fillStyle = 'rgba(10, 20, 38, 0.86)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(116, 255, 208, 0.74)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, px, py, pillW, pillH, 18);
  ctx.stroke();

  ctx.fillStyle = '#f4fbff';
  ctx.font = '700 17px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('用 手 指 刮 开', width / 2, py + pillH / 2 - 9);
  ctx.fillStyle = 'rgba(116, 255, 208, 0.9)';
  ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
  ctx.fillText('SCRATCH HERE · GOOD LUCK', width / 2, py + pillH / 2 + 14);

  // Inner edge highlight.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);
  ctx.restore();
}

function exportCardPng(prize, serial) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  const bg = ctx.createLinearGradient(0, 0, 900, 600);
  bg.addColorStop(0, '#0a1124');
  bg.addColorStop(0.55, '#141432');
  bg.addColorStop(1, '#1e1034');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 900, 600);

  ctx.strokeStyle = 'rgba(197, 139, 255, 0.36)';
  ctx.lineWidth = 2;
  roundRect(ctx, 24, 24, 852, 552, 30);
  ctx.stroke();

  const glow = ctx.createRadialGradient(700, 100, 10, 700, 100, 360);
  glow.addColorStop(0, prize.tone === 'egg' ? 'rgba(116,255,208,0.2)' : 'rgba(197,139,255,0.18)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 900, 600);

  ctx.fillStyle = 'rgba(197, 139, 255, 0.9)';
  ctx.font = '700 18px "Cascadia Code", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LOOSECK // SCRATCH CARD', 64, 84);

  ctx.fillStyle = '#f2f8fb';
  ctx.font = '800 86px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(prize.label, 64, 244);

  ctx.fillStyle = 'rgba(242, 248, 251, 0.76)';
  ctx.font = '500 28px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(prize.sub, 66, 302, 760);

  // Decorative fish / ticket emblem.
  ctx.save();
  ctx.translate(680, 408);
  ctx.strokeStyle = prize.tone === 'egg' ? '#74ffd0' : '#c58bff';
  ctx.fillStyle = prize.tone === 'egg' ? 'rgba(116,255,208,0.12)' : 'rgba(197,139,255,0.12)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-116, 0);
  ctx.bezierCurveTo(-96, -60, -32, -82, 26, -58);
  ctx.bezierCurveTo(56, -44, 74, -20, 82, 12);
  ctx.bezierCurveTo(100, -6, 120, -18, 142, -22);
  ctx.bezierCurveTo(138, 8, 126, 30, 104, 48);
  ctx.bezierCurveTo(112, 62, 118, 78, 122, 96);
  ctx.bezierCurveTo(92, 92, 68, 80, 50, 64);
  ctx.bezierCurveTo(14, 84, -30, 82, -66, 56);
  ctx.bezierCurveTo(-98, 34, -114, 16, -116, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = prize.tone === 'egg' ? '#74ffd0' : '#c58bff';
  ctx.beginPath();
  ctx.arc(-36, -15, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(242, 248, 251, 0.56)';
  ctx.font = '600 20px "Cascadia Code", Consolas, monospace';
  ctx.fillText(serial, 66, 498);
  ctx.fillStyle = 'rgba(129, 148, 169, 0.86)';
  ctx.font = '500 17px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('纯娱乐刮刮乐 · 不兑奖 · looseck.github.io', 66, 536);

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-sc');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const statusEl = root.querySelector('[data-sc-status]');
  const statsEl = root.querySelector('[data-sc-stats]');
  const cardEl = root.querySelector('[data-sc-card]');
  const prizeEl = root.querySelector('[data-sc-prize]');
  const titleEl = root.querySelector('[data-sc-title]');
  const subEl = root.querySelector('[data-sc-sub]');
  const serialEl = root.querySelector('[data-sc-serial]');
  const canvas = root.querySelector('[data-sc-canvas]');
  const burstEl = root.querySelector('[data-sc-burst]');
  const meterEl = root.querySelector('[data-sc-meter]');
  const progressEl = root.querySelector('[data-sc-progress]');
  const newBtn = root.querySelector('[data-sc-new]');
  const revealBtn = root.querySelector('[data-sc-reveal]');
  const saveBtn = root.querySelector('[data-sc-save]');
  const shareBtn = root.querySelector('[data-sc-share]');
  const ctx = canvas ? canvas.getContext('2d', { willReadFrequently: false }) : null;
  if (!ctx) return () => {};

  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const brushRadius = 24;
  let mask = createScratchMask();
  let prizeIndex = pickPrizeIndex();
  let serial = formatSerial();
  let revealed = false;
  let drawing = false;
  let activePointer = null;
  let lastPoint = null;
  let lastTick = 0;
  let cssWidth = 0;
  let cssHeight = 0;
  let stats = readStats();

  function currentPrize() {
    return PRIZES[prizeIndex];
  }

  function renderStats() {
    statsEl.textContent = `已刮 ${stats.played} 张 · 彩蛋 ${stats.egg} 次`;
  }

  function setStatus(text, tone = 'idle') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
    pulseStatus(statusEl);
  }

  function updateProgress() {
    const coverage = scratchCoverage(mask);
    const pct = Math.min(100, Math.round(coverage * 100));
    if (meterEl) meterEl.style.width = `${pct}%`;
    if (progressEl) progressEl.textContent = revealed ? '100%' : `${pct}%`;
  }

  function renderPrizeLayer() {
    const prize = currentPrize();
    prizeEl.dataset.tone = prize.tone;
    if (revealed) {
      titleEl.textContent = prize.label;
      subEl.textContent = prize.sub;
      prizeEl.dataset.revealed = 'true';
    } else {
      titleEl.textContent = '刮开看看';
      subEl.textContent = '按住涂层来回刮开';
      prizeEl.dataset.revealed = 'false';
    }
    serialEl.textContent = serial;
  }

  function paintCoating() {
    if (!cssWidth || !cssHeight) return;
    drawCoating(ctx, cssWidth, cssHeight);
  }

  function resizeCanvas(resetMask = false) {
    const rect = cardEl.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (!w || !h) return false;
    const changed = w !== cssWidth || h !== cssHeight || canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr);
    if (!changed) return false;
    cssWidth = w;
    cssHeight = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (resetMask) {
      mask = createScratchMask();
      updateProgress();
    }
    if (!revealed) paintCoating();
    return true;
  }

  function clearBurst() {
    burstEl.replaceChildren();
    root.classList.remove('is-burst');
  }

  function spawnBurst(prize) {
    clearBurst();
    if (prefersReducedMotion()) return;
    const count = prize.tone === 'egg' ? 18 : prize.tone === 'win' ? 14 : 8;
    for (let i = 0; i < count; i += 1) {
      const spark = document.createElement('i');
      const angle = (Math.PI * 2 * i) / count + (randomInt(100) / 100) * 0.35;
      const distance = 56 + randomInt(70);
      spark.className = 'mod-sc-spark';
      spark.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
      spark.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
      spark.style.setProperty('--rot', `${randomInt(180) - 90}deg`);
      spark.style.animationDelay = `${i * 14}ms`;
      if (prize.tone === 'egg' && i % 3 === 0) spark.classList.add('is-fish');
      burstEl.append(spark);
    }
    root.classList.add('is-burst');
    timers.set(() => { burstEl.replaceChildren(); root.classList.remove('is-burst'); }, 1150);
  }

  function finishReveal(byAuto) {
    if (revealed) return;
    revealed = true;
    drawing = false;
    activePointer = null;
    lastPoint = null;
    const prize = currentPrize();

    renderPrizeLayer();
    root.dataset.revealed = '1';
    cardEl.dataset.revealed = '1';
    canvas.classList.add('is-cleared');
    canvas.setAttribute('aria-label', `刮开结果：${prize.label}`);

    stats = { played: stats.played + 1, egg: stats.egg + (prize.id === 'whale' ? 1 : 0) };
    writeJSON(STATS_KEY, stats);
    renderStats();
    updateProgress();

    revealBtn.disabled = true;
    saveBtn.disabled = false;
    shareBtn.disabled = false;
    newBtn.textContent = '再来一张';
    setStatus(byAuto ? `刮到 ${Math.round(AUTO_REVEAL_COVERAGE * 100)}%，自动揭晓：${prize.label}` : `揭晓：${prize.label}`, prize.tone === 'thanks' ? 'idle' : prize.tone);
    spawnBurst(prize);

    if (prize.tone === 'egg' || prize.tone === 'win') sound('dishWin');
    else if (prize.tone === 'again') sound('pickReveal');
    else sound('coinLand', { side: 'tails' });
  }

  function evaluateProgress() {
    updateProgress();
    if (!revealed && scratchCoverage(mask) >= AUTO_REVEAL_COVERAGE) finishReveal(true);
  }

  function resetCard(playSound = true) {
    timers.clear();
    clearBurst();
    revealed = false;
    drawing = false;
    activePointer = null;
    lastPoint = null;
    prizeIndex = pickPrizeIndex();
    serial = formatSerial();
    mask = createScratchMask();
    root.dataset.revealed = '0';
    cardEl.dataset.revealed = '0';
    canvas.classList.remove('is-cleared');
    canvas.setAttribute('aria-label', '可刮开的银色涂层，按住并拖动即可刮开');
    renderPrizeLayer();
    updateProgress();
    revealBtn.disabled = false;
    saveBtn.disabled = true;
    shareBtn.disabled = true;
    newBtn.textContent = '换一张';
    setStatus('按住涂层来回刮开，刮开一半以上自动揭晓', 'idle');
    resizeCanvas(false);
    paintCoating();
    if (playSound) sound('lever');
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(event.clientX - rect.left, 0, rect.width),
      y: clamp(event.clientY - rect.top, 0, rect.height),
      w: rect.width,
      h: rect.height
    };
  }

  function scratchSegment(from, to) {
    const w = cssWidth || to.w;
    const h = cssHeight || to.h;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushRadius * 2;
    if (from) {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      markScratchLine(mask, from.x, from.y, to.x, to.y, w, h, brushRadius);
    } else {
      ctx.beginPath();
      ctx.arc(to.x, to.y, brushRadius, 0, Math.PI * 2);
      ctx.fill();
      markScratchCircle(mask, to.x, to.y, w, h, brushRadius);
    }
    ctx.restore();
  }

  function playScratchTick() {
    const now = performance.now();
    if (now - lastTick < 110) return;
    lastTick = now;
    sound('tick', { pitch: 0.9 + randomInt(25) / 100 });
  }

  function onPointerDown(event) {
    if (revealed) return;
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    drawing = true;
    activePointer = event.pointerId;
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    const point = canvasPoint(event);
    lastPoint = point;
    scratchSegment(null, point);
    playScratchTick();
    evaluateProgress();
  }

  function onPointerMove(event) {
    if (!drawing || revealed || event.pointerId !== activePointer) return;
    event.preventDefault();
    const point = canvasPoint(event);
    scratchSegment(lastPoint || point, point);
    lastPoint = point;
    playScratchTick();
    evaluateProgress();
  }

  function onPointerEnd(event) {
    if (event && event.pointerId !== undefined && event.pointerId !== activePointer) return;
    if (!drawing) return;
    drawing = false;
    activePointer = null;
    lastPoint = null;
    try { canvas.releasePointerCapture(event.pointerId); } catch {}
    evaluateProgress();
  }

  canvas.addEventListener('pointerdown', onPointerDown, { signal, passive: false });
  canvas.addEventListener('pointermove', onPointerMove, { signal, passive: false });
  canvas.addEventListener('pointerup', onPointerEnd, { signal });
  canvas.addEventListener('pointercancel', onPointerEnd, { signal });
  canvas.addEventListener('pointerleave', (event) => {
    if (drawing && event.pointerId === activePointer) onPointerEnd(event);
  }, { signal });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });

  newBtn.addEventListener('click', () => resetCard(true), { signal });
  revealBtn.addEventListener('click', () => finishReveal(false), { signal });
  saveBtn.addEventListener('click', async () => {
    const prize = currentPrize();
    const blob = await exportCardPng(prize, serial);
    if (!blob) {
      setStatus('保存失败：当前浏览器无法导出图片', 'error');
      return;
    }
    downloadBlob(blob, `looseck-scratch-${prize.id}.png`);
    setStatus('已保存卡片 PNG', 'ok');
    sound('copyOk');
  }, { signal });
  shareBtn.addEventListener('click', async () => {
    const prize = currentPrize();
    const text = `【LOOSECK 电子刮刮乐】${prize.share}（${serial}）\n纯娱乐不兑奖 · https://looseck.github.io/#tool/rng-arcade/scratch-card`;
    const ok = await copyText(text);
    setStatus(ok ? '已复制分享文案' : '复制失败，请手动复制', ok ? 'ok' : 'error');
    if (ok) sound('copyOk');
  }, { signal });

  const resizeObserver = new ResizeObserver(() => {
    if (abort.signal.aborted || revealed) return;
    const rect = cardEl.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (!w || !h) return;
    if (Math.abs(w - cssWidth) > 3 || Math.abs(h - cssHeight) > 3) {
      resizeCanvas(true);
      paintCoating();
    }
  });
  try { resizeObserver.observe(cardEl); } catch {}

  renderStats();
  resetCard(false);
  // Layout may settle after insertion; make sure the canvas gets its real box.
  timers.set(() => {
    if (abort.signal.aborted || revealed) return;
    if (resizeCanvas(true)) paintCoating();
  }, 40);

  return () => {
    abort.abort();
    timers.clear();
    try { resizeObserver.disconnect(); } catch {}
    host.replaceChildren();
  };
}
