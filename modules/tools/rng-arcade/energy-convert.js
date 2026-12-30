/* --------------------------------------------------------------------------
   Cabinet: 打工人能量换算器 (ENERGY_CALC.EXE)
   Turns any phrase or number into an over-the-top "worker energy report":
   brick-shift hours, milk tea cups, fish-slacking index and seconds until
   meltdown. All rates are fictional and for entertainment only; nothing is
   sent or saved. Also exports a 900x1200 meme PNG locally.
   -------------------------------------------------------------------------- */

import { createTimers, pulseStatus, prefersReducedMotion, copyText } from './util.js';

export const id = 'energy-convert';

export const BRICK_RATE = 24.5; // fictional hourly rate
export const MILK_TEA_PRICE = 18; // fictional cup price
const QUICK_PICKS = ['老板画的一个饼', '一杯奶茶', '一次周会', '一小时加班', '一个紧急需求', '100 块钱'];
const FRIED_PATTERN = /发疯|爆炸|崩溃|炸了|下班|放假|周末|回家|辞职/;

const TEMPLATE = `
  <div class="mod-ec">
    <div class="mod-ec-inputbar">
      <label class="mod-ec-field">
        <span>输入任何东西（物品 / 事件 / 数字）</span>
        <input type="text" data-ec-input maxlength="36" value="老板画的一个饼" placeholder="比如：一杯奶茶、一次周会、老板画的饼" autocomplete="off" enterkeyhint="go">
      </label>
      <button type="button" class="mod-ec-btn mod-ec-btn--primary" data-ec-go>开始换算</button>
    </div>

    <div class="mod-ec-quick" role="group" aria-label="快捷示例">
      ${QUICK_PICKS.map((item, index) => `<button type="button" class="mod-ec-chip" data-ec-quick="${index}">${item}</button>`).join('')}
    </div>

    <div class="mod-ec-stage" data-ec-stage data-state="idle">
      <div class="mod-ec-head">
        <div>
          <span class="mod-ec-kicker">WORKER_ENERGY // ENTERTAINMENT ONLY</span>
          <p class="mod-ec-formula" data-ec-formula>等待输入 · 换算结果会显示在这里</p>
        </div>
        <div class="mod-ec-alarm" data-ec-alarm aria-hidden="true">
          <i></i><i></i><i></i>
        </div>
      </div>

      <div class="mod-ec-grid">
        <div class="mod-ec-card">
          <span>需要搬砖</span>
          <strong data-ec-hours>--</strong>
          <em>小时</em>
        </div>
        <div class="mod-ec-card">
          <span>能买奶茶</span>
          <strong data-ec-tea>--</strong>
          <em>杯</em>
        </div>
        <div class="mod-ec-card">
          <span>大肥鱼摸鱼指数</span>
          <strong data-ec-fish>--</strong>
          <em>/ 100</em>
        </div>
        <div class="mod-ec-card mod-ec-card--danger">
          <span>离发疯还有</span>
          <strong data-ec-seconds>--</strong>
          <em data-ec-seconds-sub>秒</em>
        </div>
      </div>

      <div class="mod-ec-bars" data-ec-bars>
        <div class="mod-ec-bar-row">
          <span>搬砖强度</span>
          <div class="mod-ec-track"><i data-ec-bar="hours"></i></div>
          <b data-ec-bar-label="hours">0%</b>
        </div>
        <div class="mod-ec-bar-row">
          <span>奶茶自由</span>
          <div class="mod-ec-track"><i data-ec-bar="tea"></i></div>
          <b data-ec-bar-label="tea">0%</b>
        </div>
        <div class="mod-ec-bar-row">
          <span>摸鱼指数</span>
          <div class="mod-ec-track"><i data-ec-bar="fish"></i></div>
          <b data-ec-bar-label="fish">0%</b>
        </div>
      </div>

      <div class="mod-ec-stamp" data-ec-stamp aria-hidden="true">已确诊为赛博牛马</div>
    </div>

    <div class="mod-ec-actions">
      <button type="button" class="mod-ec-btn mod-ec-btn--export" data-ec-export disabled>生成梗图 PNG</button>
      <button type="button" class="mod-ec-btn" data-ec-copy disabled>复制结果</button>
    </div>

    <p class="mod-ec-status" data-ec-status role="status" aria-live="polite">输入一点东西，或者点上面的快捷示例</p>
    <p class="mod-ec-note">娱乐向换算：按虚构的「1 小时搬砖 ¥${BRICK_RATE}、奶茶 ¥${MILK_TEA_PRICE} / 杯」计算，不代表真实收入或报价；输入不保存。</p>
  </div>
`;

function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function convertEnergy(raw) {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 36);
  if (!text) return null;
  const hash = hashString(text);
  const seed = hash / 0xffffffff;
  const numberMatch = text.match(/(\d+(?:\.\d+)?)/);
  let magnitude = 1;
  if (numberMatch) {
    const n = Number(numberMatch[1]);
    magnitude = Number.isFinite(n) ? clamp(Math.log10(Math.max(n, 1) + 1), 0.2, 1.8) : 1;
  }
  const hours = round1(clamp((1.2 + seed * 7.8) * (0.72 + magnitude * 0.36), 0.8, 18.5));
  const milkTea = round1(clamp((hours * BRICK_RATE) / MILK_TEA_PRICE, 0.2, 32));
  const fishIndex = Math.round(clamp(104 - (hours / 18.5) * 64 + ((hash >>> 8) % 27) - 12, 3, 100));
  let seconds = Math.round(hours * 840 * (0.72 + ((hash >>> 16) % 61) / 100));
  const isFried = FRIED_PATTERN.test(text) || seconds <= 0;
  if (isFried) seconds = 0;

  return Object.freeze({
    text,
    hours,
    milkTea,
    fishIndex,
    seconds,
    isFried,
    hoursPct: Math.round(clamp((hours / 18.5) * 100, 4, 100)),
    teaPct: Math.round(clamp((milkTea / 32) * 100, 4, 100)),
    fishPct: fishIndex
  });
}

export function formatEnergyText(result) {
  if (!result) return '';
  const secondsLine = result.isFried
    ? '离发疯还有：0 秒（已发疯，请尽快投喂大肥鱼）'
    : `离发疯还有：${result.seconds.toLocaleString('en-US')} 秒`;
  return [
    `【打工人能量换算报告】`,
    `“${result.text}”`,
    `需要搬砖：${result.hours.toFixed(1)} 小时`,
    `能买奶茶：${result.milkTea.toFixed(1)} 杯`,
    `大肥鱼摸鱼指数：${result.fishIndex} / 100`,
    secondsLine,
    `诊断结果：已确诊为赛博牛马`,
    `（娱乐换算，不构成任何真实报价）`
  ].join('\n');
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth, maxLines = 2) {
  const chars = Array.from(text);
  const lines = [];
  let line = '';
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length === maxLines) break;
    } else {
      line = test;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  else if (lines.length === maxLines && line && lines.join('').length < chars.length) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

export function drawEnergyMeme(result) {
  if (!result) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 900, 1200);
  bg.addColorStop(0, '#090e1e');
  bg.addColorStop(0.55, '#16122c');
  bg.addColorStop(1, '#24101b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 900, 1200);

  ctx.strokeStyle = 'rgba(197, 139, 255, 0.1)';
  ctx.lineWidth = 1;
  for (let x = 60; x < 900; x += 60) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1200); ctx.stroke();
  }
  for (let y = 60; y < 1200; y += 60) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(900, y); ctx.stroke();
  }

  const glow = ctx.createRadialGradient(720, 130, 10, 720, 130, 520);
  glow.addColorStop(0, 'rgba(255, 107, 143, 0.22)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 900, 800);

  ctx.strokeStyle = 'rgba(197, 139, 255, 0.36)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 34, 34, 832, 1132, 32);
  ctx.stroke();

  ctx.fillStyle = 'rgba(197, 139, 255, 0.92)';
  ctx.font = '700 20px "Cascadia Code", Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LOOSECK // WORKER_ENERGY_REPORT', 74, 92);

  ctx.fillStyle = '#f6fbff';
  ctx.font = '800 56px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText('打工人能量换算报告', 74, 178);

  // Input quote box
  roundRectPath(ctx, 74, 222, 752, 150, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffcf7a';
  ctx.font = '700 20px "Microsoft YaHei", sans-serif';
  ctx.fillText('本次换算对象', 102, 266);
  ctx.fillStyle = '#f6fbff';
  ctx.font = '800 42px "Microsoft YaHei", "PingFang SC", sans-serif';
  const inputLines = wrapText(ctx, `“${result.text}”`, 690, 2);
  inputLines.forEach((line, i) => ctx.fillText(line, 102, 320 + i * 52));

  // Big number: brick hours
  ctx.fillStyle = '#b9c7d6';
  ctx.font = '600 24px "Microsoft YaHei", sans-serif';
  ctx.fillText('需要搬砖', 74, 446);
  ctx.fillStyle = '#c58bff';
  ctx.font = '900 128px "Cascadia Code", Consolas, monospace';
  ctx.fillText(result.hours.toFixed(1), 70, 570);
  const hoursWidth = ctx.measureText(result.hours.toFixed(1)).width;
  ctx.fillStyle = '#f6fbff';
  ctx.font = '800 44px "Microsoft YaHei", sans-serif';
  ctx.fillText('小时', 74 + hoursWidth + 18, 558);

  // Stat cards
  const stats = [
    ['能买奶茶', `${result.milkTea.toFixed(1)} 杯`],
    ['大肥鱼摸鱼指数', `${result.fishIndex} / 100`],
    ['离发疯还有', result.isFried ? '已发疯' : `${result.seconds.toLocaleString('en-US')} 秒`]
  ];
  stats.forEach(([label, value], i) => {
    const x = 74 + i * 258;
    roundRectPath(ctx, x, 624, 240, 142, 20);
    ctx.fillStyle = 'rgba(6, 11, 22, 0.72)';
    ctx.fill();
    ctx.strokeStyle = i === 2 ? 'rgba(255, 125, 142, 0.42)' : 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#8f9fb5';
    ctx.font = '600 20px "Microsoft YaHei", sans-serif';
    ctx.fillText(label, x + 22, 668);
    ctx.fillStyle = i === 2 ? '#ff9d9d' : '#f6fbff';
    ctx.font = '800 36px "Cascadia Code", "Microsoft YaHei", monospace';
    const valueText = wrapText(ctx, value, 198, 1)[0] || value;
    ctx.fillText(valueText, x + 22, 724);
  });

  // Bars
  const bars = [
    ['搬砖强度', result.hoursPct, '#c58bff', '#ff6bd6'],
    ['奶茶自由', result.teaPct, '#ffcf7a', '#ff9d66'],
    ['摸鱼指数', result.fishPct, '#7dffd4', '#64e7ff']
  ];
  bars.forEach(([label, pct, c1, c2], i) => {
    const y = 826 + i * 78;
    ctx.fillStyle = '#b9c7d6';
    ctx.font = '600 22px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, 74, y + 8);
    roundRectPath(ctx, 220, y - 20, 520, 34, 17);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fill();
    const width = Math.max(20, (520 * pct) / 100);
    const grad = ctx.createLinearGradient(220, 0, 220 + width, 0);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    roundRectPath(ctx, 220, y - 20, width, 34, 17);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.fillStyle = '#f6fbff';
    ctx.font = '700 22px "Cascadia Code", Consolas, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, 820, y + 7);
  });
  ctx.textAlign = 'left';

  if (result.isFried) {
    ctx.fillStyle = '#ff9d9d';
    ctx.font = '700 24px "Microsoft YaHei", sans-serif';
    ctx.fillText('已发疯，请尽快投喂大肥鱼', 74, 1074);
  }

  // Stamp
  ctx.save();
  ctx.translate(676, 1004);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(255, 94, 108, 0.92)';
  ctx.lineWidth = 5;
  roundRectPath(ctx, -184, -46, 368, 92, 16);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 94, 108, 0.92)';
  ctx.font = '800 34px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('已确诊为赛博牛马', 0, 2);
  ctx.restore();

  ctx.fillStyle = '#8194a9';
  ctx.font = '500 18px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('娱乐换算 · 按 1 小时搬砖 ¥24.5 / 奶茶 ¥18 虚构基准计算 · 不构成真实报价', 74, 1126);

  return canvas;
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-ec');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const input = root.querySelector('[data-ec-input]');
  const quickButtons = Array.from(root.querySelectorAll('[data-ec-quick]'));
  const goBtn = root.querySelector('[data-ec-go]');
  const exportBtn = root.querySelector('[data-ec-export]');
  const copyBtn = root.querySelector('[data-ec-copy]');
  const stage = root.querySelector('[data-ec-stage]');
  const formulaEl = root.querySelector('[data-ec-formula]');
  const hoursEl = root.querySelector('[data-ec-hours]');
  const teaEl = root.querySelector('[data-ec-tea]');
  const fishEl = root.querySelector('[data-ec-fish]');
  const secondsEl = root.querySelector('[data-ec-seconds]');
  const secondsSubEl = root.querySelector('[data-ec-seconds-sub]');
  const bars = root.querySelector('[data-ec-bars]');
  const barEls = {
    hours: root.querySelector('[data-ec-bar="hours"]'),
    tea: root.querySelector('[data-ec-bar="tea"]'),
    fish: root.querySelector('[data-ec-bar="fish"]')
  };
  const barLabels = {
    hours: root.querySelector('[data-ec-bar-label="hours"]'),
    tea: root.querySelector('[data-ec-bar-label="tea"]'),
    fish: root.querySelector('[data-ec-bar-label="fish"]')
  };
  const alarm = root.querySelector('[data-ec-alarm]');
  const stamp = root.querySelector('[data-ec-stamp]');
  const statusEl = root.querySelector('[data-ec-status]');

  let current = null;
  let exportUrl = '';

  function setStatus(text, tone = 'idle') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
    pulseStatus(statusEl);
  }

  function animateOnce(node, keyframes, options) {
    if (!node || prefersReducedMotion() || typeof node.animate !== 'function') return;
    try { node.animate(keyframes, options); } catch {}
  }

  function renderResult(result, triggerFx = true) {
    current = result;
    stage.dataset.state = 'ready';
    formulaEl.textContent = `“${result.text}” ≈ ${result.hours.toFixed(1)} 小时搬砖 ≈ ${result.milkTea.toFixed(1)} 杯奶茶`;
    hoursEl.textContent = result.hours.toFixed(1);
    teaEl.textContent = result.milkTea.toFixed(1);
    fishEl.textContent = String(result.fishIndex);
    if (result.isFried) {
      secondsEl.textContent = '已发疯';
      secondsSubEl.textContent = '请尽快投喂大肥鱼';
    } else {
      secondsEl.textContent = result.seconds.toLocaleString('en-US');
      secondsSubEl.textContent = '秒';
    }
    barEls.hours.style.width = `${result.hoursPct}%`;
    barEls.tea.style.width = `${result.teaPct}%`;
    barEls.fish.style.width = `${result.fishPct}%`;
    barLabels.hours.textContent = `${result.hoursPct}%`;
    barLabels.tea.textContent = `${result.teaPct}%`;
    barLabels.fish.textContent = `${result.fishPct}%`;
    exportBtn.disabled = false;
    copyBtn.disabled = false;

    if (triggerFx) {
      animateOnce(stamp, [
        { opacity: 0, transform: 'rotate(-10deg) scale(1.65)' },
        { opacity: 1, transform: 'rotate(-6deg) scale(1)', offset: 0.72 },
        { opacity: 1, transform: 'rotate(-6deg) scale(1)' }
      ], { duration: 320, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
      animateOnce(alarm, [
        { opacity: 0.35 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }
      ], { duration: 720, easing: 'ease-out' });
      if (bars) {
        animateOnce(bars, [
          { opacity: 0.55, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 220, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
      }
    }
  }

  function runConversion(playSound = true) {
    const result = convertEnergy(input.value);
    if (!result) {
      current = null;
      stage.dataset.state = 'idle';
      formulaEl.textContent = '等待输入 · 换算结果会显示在这里';
      hoursEl.textContent = '--';
      teaEl.textContent = '--';
      fishEl.textContent = '--';
      secondsEl.textContent = '--';
      secondsSubEl.textContent = '秒';
      Object.values(barEls).forEach((bar) => { bar.style.width = '0%'; });
      Object.values(barLabels).forEach((label) => { label.textContent = '0%'; });
      exportBtn.disabled = true;
      copyBtn.disabled = true;
      setStatus('先输入一点东西再换算', 'error');
      return;
    }
    renderResult(result, true);
    setStatus(result.isFried ? '换算完成 · 检测到高危牛马信号，已发疯' : '换算完成 · 已确诊为赛博牛马', result.isFried ? 'warn' : 'ok');
    if (playSound) {
      sound('alarm');
      sound('stamp', { delay: 0.24 });
    }
  }

  goBtn.addEventListener('click', () => runConversion(true), { signal });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runConversion(true);
    }
  }, { signal });

  quickButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = QUICK_PICKS[Number(btn.dataset.ecQuick)] || QUICK_PICKS[0];
      input.value = text;
      runConversion(true);
    }, { signal });
  });

  copyBtn.addEventListener('click', async () => {
    const text = formatEnergyText(current);
    if (!text) return;
    const ok = await copyText(text);
    copyBtn.textContent = ok ? '已复制 ✓' : '复制失败';
    copyBtn.dataset.copied = ok ? 'true' : 'false';
    if (ok) sound('copyOk');
    setStatus(ok ? '换算结果已复制' : '复制失败，请手动选中复制', ok ? 'ok' : 'error');
    timers.set(() => {
      if (!abort.signal.aborted) {
        copyBtn.textContent = '复制结果';
        copyBtn.dataset.copied = 'false';
      }
    }, 1600);
  }, { signal });

  exportBtn.addEventListener('click', () => {
    const canvas = drawEnergyMeme(current);
    if (!canvas) {
      setStatus('导出失败：当前浏览器无法生成图片', 'error');
      return;
    }
    try {
      canvas.toBlob((blob) => {
        if (abort.signal.aborted) return;
        if (!blob) {
          setStatus('导出失败：当前浏览器无法生成 PNG', 'error');
          return;
        }
        if (exportUrl) URL.revokeObjectURL(exportUrl);
        exportUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = exportUrl;
        link.download = `looseck-worker-energy-${Date.now()}.png`;
        link.rel = 'noopener';
        document.body.append(link);
        link.click();
        link.remove();
        timers.set(() => {
          URL.revokeObjectURL(exportUrl);
          exportUrl = '';
        }, 2500);
        setStatus('梗图 PNG 已开始下载', 'ok');
        sound('copyOk');
      }, 'image/png');
    } catch {
      setStatus('导出失败：当前浏览器无法生成 PNG', 'error');
    }
  }, { signal });

  return () => {
    abort.abort();
    timers.clearAll();
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    host.replaceChildren();
  };
}
