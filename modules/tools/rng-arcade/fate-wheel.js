/* --------------------------------------------------------------------------
   Cabinet: 万能命运转盘 (FATE_WHEEL.EXE)
   A local SVG wheel with 2–12 user options; eases out on the random sector.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON } from '../../../shared/storage.js';
import { createTimers, prefersReducedMotion, randomInt, pulseStatus, copyText } from './util.js';

export const id = 'fate-wheel';

const OPTIONS_KEY = 'mod-rng-fate-wheel-options-v1';
const MAX_OPTIONS = 12;
const MIN_OPTIONS = 2;
const SPIN_MS = 1400;
const PROMPT_TEXT = '命运说：先写上选项，再转一次。';

const TEMPLATES = Object.freeze([
  {
    id: 'go-out',
    label: '去哪玩',
    options: ['西湖边走走', '运河夜游', '逛商场', '找家咖啡馆', '爬宝石山', '在家躺着']
  },
  {
    id: 'weekend',
    label: '周末做什么',
    options: ['睡到自然醒', '打一下午游戏', '看一部电影', '出门骑行', '收拾房间', '约朋友吃饭']
  },
  {
    id: 'drink',
    label: '今晚喝什么',
    options: ['奶茶', '冰美式', '柠檬茶', '温开水', '可乐', '精酿啤酒']
  }
]);

const DEFAULT_OPTIONS = Object.freeze([
  '火锅',
  '烤肉',
  '寿司',
  '麻辣烫',
  '炸鸡',
  '轻食沙拉'
]);

const SLICE_FILLS = [
  'rgba(197, 139, 255, 0.32)',
  'rgba(255, 107, 214, 0.26)',
  'rgba(100, 231, 255, 0.18)',
  'rgba(255, 255, 255, 0.07)',
  'rgba(197, 139, 255, 0.2)',
  'rgba(255, 212, 121, 0.16)'
];

const TEMPLATE = `
  <div class="mod-fw">
    <div class="mod-fw-layout">
      <div class="mod-fw-stage">
        <div class="mod-fw-wheel-wrap">
          <span class="mod-fw-pointer" aria-hidden="true"></span>
          <div class="mod-fw-wheel" data-wheel>
            <svg class="mod-fw-svg" data-wheel-svg viewBox="0 0 200 200" role="img" aria-label="命运转盘"></svg>
          </div>
        </div>
        <p class="mod-fw-result" data-result role="status" aria-live="polite">${PROMPT_TEXT}</p>
        <div class="mod-fw-actions">
          <button type="button" class="mod-fw-btn mod-fw-btn--primary" data-spin disabled>转动命运</button>
          <button type="button" class="mod-fw-btn" data-copy disabled>复制结果</button>
        </div>
      </div>

      <div class="mod-fw-side">
        <div class="mod-fw-templates" role="group" aria-label="选项模板">
          <span class="mod-fw-side__title">懒得写？套个模板</span>
          <div class="mod-fw-templates__row" data-templates></div>
        </div>
        <label class="mod-fw-label" for="mod-fw-options">转盘选项（每行一个，2–${MAX_OPTIONS} 个）</label>
        <textarea id="mod-fw-options" class="mod-fw-textarea" rows="7" spellcheck="false" autocomplete="off" data-options placeholder="火锅&#10;烤肉&#10;寿司"></textarea>
        <p class="mod-fw-hint" data-hint></p>
      </div>
    </div>
  </div>
`;

function normalizeOptions(value) {
  if (!Array.isArray(value)) return [...DEFAULT_OPTIONS];
  const cleaned = value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, MAX_OPTIONS);
  return cleaned.length >= MIN_OPTIONS ? cleaned : [...DEFAULT_OPTIONS];
}

function parseLines(text) {
  const seen = new Set();
  const out = [];
  String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .forEach((line) => {
      if (!line || line.length > 24) return;
      if (seen.has(line)) return;
      seen.add(line);
      out.push(line);
    });
  return out;
}

function pointAt(angleDeg, radius, center = 100) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: center + radius * Math.sin(rad),
    y: center - radius * Math.cos(rad)
  };
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-fw');
  const svg = host.querySelector('[data-wheel-svg]');
  const wheel = host.querySelector('[data-wheel]');
  const resultEl = host.querySelector('[data-result]');
  const spinBtn = host.querySelector('[data-spin]');
  const copyBtn = host.querySelector('[data-copy]');
  const templatesRow = host.querySelector('[data-templates]');
  const textarea = host.querySelector('[data-options]');
  const hint = host.querySelector('[data-hint]');

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  let options = normalizeOptions(readJSON(OPTIONS_KEY, DEFAULT_OPTIONS));
  let rotation = 0;
  let spinning = false;
  let current = null;

  // Labels are laid radially between the hub and the rim; measure with the
  // page font so long options shrink first and only then truncate with "…".
  const measureCtx = document.createElement('canvas').getContext('2d');
  const wheelFontFamily = window.getComputedStyle(root).fontFamily || 'sans-serif';
  const LABEL_MAX_WIDTH = 58;
  const LABEL_MIN_FONT = 6.2;

  function measureLabelWidth(text, fontSize) {
    if (!measureCtx) return Array.from(text).length * fontSize;
    measureCtx.font = `700 ${fontSize}px ${wheelFontFamily}`;
    return measureCtx.measureText(text).width;
  }

  function fitWheelLabel(label, baseSize) {
    let fontSize = baseSize;
    while (fontSize > LABEL_MIN_FONT && measureLabelWidth(label, fontSize) > LABEL_MAX_WIDTH) {
      const next = Math.round((fontSize - 0.3) * 10) / 10;
      if (next < LABEL_MIN_FONT) break;
      fontSize = next;
    }
    if (measureLabelWidth(label, fontSize) <= LABEL_MAX_WIDTH) {
      return { text: label, fontSize };
    }
    const chars = Array.from(label);
    while (chars.length > 1) {
      chars.pop();
      const candidate = `${chars.join('')}…`;
      if (measureLabelWidth(candidate, fontSize) <= LABEL_MAX_WIDTH) {
        return { text: candidate, fontSize };
      }
    }
    return { text: '…', fontSize };
  }

  textarea.value = options.join('\n');

  function setHint() {
    const lines = parseLines(textarea.value);
    const overflow = lines.length - MAX_OPTIONS;
    const valid = lines.length >= MIN_OPTIONS;
    if (!valid) {
      hint.textContent = `至少写 ${MIN_OPTIONS} 个选项，现在只有 ${lines.length} 个。`;
      hint.dataset.state = 'warn';
    } else if (overflow > 0) {
      hint.textContent = `最多 ${MAX_OPTIONS} 个，已取前 ${MAX_OPTIONS} 个（多出 ${overflow} 个不参与）。`;
      hint.dataset.state = 'warn';
    } else {
      hint.textContent = `${lines.length} / ${MAX_OPTIONS} 个选项`;
      hint.dataset.state = '';
    }
    return { lines, valid };
  }

  function drawWheel(list) {
    const n = list.length;
    if (n < MIN_OPTIONS) {
      svg.innerHTML = `
        <circle cx="100" cy="100" r="94" fill="rgba(8,10,24,0.9)" stroke="rgba(255,255,255,0.12)" stroke-width="2" stroke-dasharray="5 6" />
        <text x="100" y="97" text-anchor="middle" font-size="11" fill="rgba(185,199,214,0.75)">转盘待命中</text>
        <text x="100" y="113" text-anchor="middle" font-size="8" fill="rgba(129,148,169,0.85)">至少 2 个选项</text>`;
      svg.setAttribute('aria-label', '命运转盘（暂无选项）');
      return;
    }

    const seg = 360 / n;
    const parts = [];
    parts.push('<circle cx="100" cy="100" r="97" fill="rgba(6,8,20,0.92)" stroke="rgba(197,139,255,0.4)" stroke-width="2" />');

    const baseSize = n <= 4 ? 10.2 : n <= 6 ? 9.6 : n <= 8 ? 8.8 : n <= 10 ? 8.2 : 7.6;
    const labelRadius = 57.5;
    const labelY = 100 - labelRadius;

    for (let i = 0; i < n; i += 1) {
      const centerAngle = i * seg;
      const start = centerAngle - seg / 2;
      const end = centerAngle + seg / 2;
      const fill = SLICE_FILLS[i % SLICE_FILLS.length];
      if (n === 2) {
        const top = pointAt(start, 94);
        const bottom = pointAt(end, 94);
        parts.push(
          `<path d="M100 100 L${top.x.toFixed(2)} ${top.y.toFixed(2)} A94 94 0 ${centerAngle > 0 && centerAngle < 180 ? 1 : 0} 1 ${bottom.x.toFixed(2)} ${bottom.y.toFixed(2)} Z" fill="${fill}" stroke="rgba(255,255,255,0.14)" stroke-width="0.7" />`
        );
      } else {
        const p1 = pointAt(start, 94);
        const p2 = pointAt(end, 94);
        const large = seg > 180 ? 1 : 0;
        parts.push(
          `<path d="M100 100 L${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A94 94 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} Z" fill="${fill}" stroke="rgba(255,255,255,0.14)" stroke-width="0.7" />`
        );
      }

      // Read outward along each radius; flip the baseline so no label ends up
      // upside down. Long labels shrink, then truncate, and keep the full
      // wording in <title> plus the result line below the wheel.
      const fitted = fitWheelLabel(list[i], baseSize);
      const extraRotate = centerAngle > 180 ? 90 : -90;
      parts.push(
        `<g transform="rotate(${centerAngle.toFixed(2)} 100 100)">` +
          `<text x="100" y="${labelY.toFixed(2)}" text-anchor="middle" dominant-baseline="central" font-size="${fitted.fontSize.toFixed(1)}" font-weight="700" fill="#f2f8fb" style="pointer-events:none" transform="rotate(${extraRotate} 100 ${labelY.toFixed(2)})">` +
            `<title>${escapeXML(list[i])}</title>${escapeXML(fitted.text)}` +
          `</text>` +
        `</g>`
      );
    }

    parts.push('<circle cx="100" cy="100" r="15" fill="#0b0e1f" stroke="rgba(197,139,255,0.7)" stroke-width="1.6" />');
    parts.push('<circle cx="100" cy="100" r="4.5" fill="#c58bff" />');
    svg.innerHTML = parts.join('');
    svg.setAttribute('aria-label', `命运转盘，共 ${n} 个选项`);
  }

  function applyOptions({ resetRotation = true } = {}) {
    const { lines, valid } = setHint();
    const effective = lines.slice(0, MAX_OPTIONS);
    drawWheel(effective);
    if (resetRotation) {
      spinning = false;
      timers.clearAll();
      wheel.classList.remove('is-settling');
      root.classList.remove('is-spinning');
      rotation = 0;
      wheel.style.transition = 'none';
      wheel.style.transform = 'rotate(0deg)';
      void wheel.offsetWidth;
      wheel.style.transition = '';
      current = null;
      copyBtn.disabled = true;
      resultEl.textContent = PROMPT_TEXT;
      resultEl.dataset.state = 'idle';
    }
    spinBtn.disabled = !valid || spinning;
    return effective;
  }

  function escapeXML(text) {
    return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch]));
  }

  function restoreTemplate(tpl) {
    if (spinning) return;
    textarea.value = tpl.options.join('\n');
    options = [...tpl.options];
    writeJSON(OPTIONS_KEY, options);
    applyOptions();
  }

  function pulseResult() {
    pulseStatus(resultEl);
  }

  function finish(list, index) {
    spinning = false;
    root.classList.remove('is-spinning');
    spinBtn.disabled = false;
    current = list[index];
    resultEl.textContent = `命运说：${current}`;
    resultEl.dataset.state = 'done';
    pulseResult();
    copyBtn.disabled = false;
    sound('wheelStop');
  }

  function spin() {
    if (spinning) return;
    const list = applyOptions({ resetRotation: false });
    if (list.length < MIN_OPTIONS) return;

    timers.clearAll();
    spinning = true;
    root.classList.add('is-spinning');
    spinBtn.disabled = true;
    copyBtn.disabled = true;
    resultEl.dataset.state = 'rolling';
    resultEl.textContent = '转盘在转，命运正在挑……';

    const index = randomInt(list.length);
    const seg = 360 / list.length;
    // Sector i is centred at i*seg clockwise from the top pointer; rotate it under the pointer.
    const desired = (360 - index * seg) % 360;
    const currentMod = ((rotation % 360) + 360) % 360;
    let delta = (desired - currentMod + 360) % 360;
    if (delta < seg * 0.3 && list.length > 1) delta += 360;
    const laps = 4 + randomInt(2);
    const next = rotation + laps * 360 + delta;
    rotation = next;

    // Tiny jitter inside the sector so repeated picks on the same slice still look honest.
    const jitter = (randomInt(1000) / 1000 - 0.5) * Math.max(0, seg - 8) * 0.5;
    const finalRotation = next + jitter;
    rotation = finalRotation;

    if (prefersReducedMotion()) {
      wheel.style.transition = 'none';
      wheel.style.transform = `rotate(${finalRotation}deg)`;
      finish(list, index);
      return;
    }

    sound('lever');
    sound('wheelTicks', {
      duration: SPIN_MS / 1000,
      count: Math.min(26, Math.max(14, list.length * 4))
    });
    wheel.style.transition = `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.72, 0.12, 1)`;
    wheel.style.transform = `rotate(${finalRotation}deg)`;
    timers.set(() => {
      wheel.classList.add('is-settling');
      timers.set(() => wheel.classList.remove('is-settling'), 260);
      finish(list, index);
    }, SPIN_MS + 40);
  }

  templatesRow.replaceChildren();
  TEMPLATES.forEach((tpl) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mod-fw-tpl';
    btn.dataset.template = tpl.id;
    btn.textContent = tpl.label;
    btn.addEventListener('click', () => restoreTemplate(tpl), { signal });
    templatesRow.append(btn);
  });

  textarea.addEventListener('input', () => {
    if (spinning) return;
    const { lines } = setHint();
    const valid = lines.length >= MIN_OPTIONS;
    if (valid) {
      options = lines.slice(0, MAX_OPTIONS);
      writeJSON(OPTIONS_KEY, options);
      drawWheel(options);
      if (spinBtn.disabled) spinBtn.disabled = false;
    } else {
      drawWheel([]);
      spinBtn.disabled = true;
    }
  }, { signal });

  spinBtn.addEventListener('click', spin, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!current) return;
    const ok = await copyText(`命运说：${current}`);
    if (ok) sound('copyOk');
    copyBtn.textContent = ok ? '已复制' : '复制失败';
    timers.set(() => {
      if (copyBtn.isConnected) copyBtn.textContent = '复制结果';
    }, 1600);
  }, { signal });

  applyOptions();

  return function cleanup() {
    timers.clearAll();
    spinning = false;
    abort.abort();
  };
}