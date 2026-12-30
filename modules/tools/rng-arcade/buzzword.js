/* --------------------------------------------------------------------------
   Cabinet: 抽象词条生成器 (BUZZ_WORD.EXE)
   Lightweight local jargon generator: splices a faux consulting title,
   subtitle, three bullet points and a closing line from three word banks,
   then shows them on a CSS 16:9 fake PPT cover. Copy-only, no storage.
   -------------------------------------------------------------------------- */

import { createTimers, pulseStatus, randomInt, prefersReducedMotion, copyText } from './util.js';

export const id = 'buzzword';

export const PREFIXES = Object.freeze([
  '赛博', '量子', '多模态', '云端', '异构', '大肥鱼', '神经', '沉浸式', '去中心化', '弹性'
]);

export const MIDDLES = Object.freeze([
  '情绪价值', '赋能', '闭环', '颗粒度', '底层逻辑', '抓手', '生态位', '心智', '协同', '增量', '确定性', '长期主义'
]);

export const ENDINGS = Object.freeze([
  '增强现实', '落地范式', '对齐机制', '增长飞轮', '价值锚点', '方法论', '组合拳', '护城河', '新叙事', '操作系统', '能力底座', '破局点'
]);

const EYEBROWS = Object.freeze([
  '战略赋能汇报',
  '年度增长飞轮',
  '组织提效方案',
  '生态协同蓝图',
  '摸鱼型数字化转型',
  'Q4 关键战役复盘'
]);

const SUBTITLE_TEMPLATES = Object.freeze([
  (p, m, e) => `以${p}${m}为核心，构建可复用的${e}。`,
  (p, m, e) => `用${p}${m}重构业务链路，沉淀${e}。`,
  (p, m, e) => `聚焦${p}${m}，打造面向未来的${e}。`,
  (p, m, e) => `从${p}${m}出发，找到业务增长的${e}。`,
  (p, m, e) => `把${p}${m}讲清楚，把${e}做扎实。`
]);

const POINT_TEMPLATES = Object.freeze([
  (p, m, e) => `围绕「${p}${m}」建立可量化的${e}，让${m}真正可落地。`,
  (p, m, e) => `打通${p}${m}到${e}的完整链路，形成业务闭环。`,
  (p, m, e) => `以${p}${m}为抓手，持续沉淀${e}与组织能力。`,
  (p, m, e) => `用${p}视角重做${m}，在${e}上形成差异化心智。`,
  (p, m, e) => `先对齐${p}${m}，再拆解${e}，最后复盘${m}颗粒度。`,
  (p, m, e) => `把${m}升级为${p}${e}，实现降本增效与情绪价值双赢。`
]);

const SUMMARY_TEMPLATES = Object.freeze([
  (p, m, e) => `打通${p}${m}闭环，形成${e}新抓手。`,
  (p, m, e) => `用${p}思维重构${m}，让${e}可感知、可复用、可汇报。`,
  (p, m, e) => `聚焦${p}${m}，以${e}实现降本增效与情绪价值双赢。`,
  (p, m, e) => `把${m}做成${e}，把${e}讲成${p}${m}。`,
  (p, m, e) => `以${p}${m}为支点，撬动${e}的下一轮增长。`
]);

function pick(list, avoid = '') {
  if (list.length <= 1) return list[0];
  let value = list[randomInt(list.length)];
  let guard = 0;
  while (value === avoid && guard < 6) {
    value = list[randomInt(list.length)];
    guard += 1;
  }
  return value;
}

export function generateBuzzword() {
  const p = pick(PREFIXES);
  const m = pick(MIDDLES);
  const e = pick(ENDINGS);
  const title = `${p}${m}${e}`;
  const subtitle = SUBTITLE_TEMPLATES[randomInt(SUBTITLE_TEMPLATES.length)](p, m, e);
  const pointTemplates = [...POINT_TEMPLATES];
  const points = [];
  for (let i = 0; i < 3; i += 1) {
    const template = pointTemplates.splice(randomInt(pointTemplates.length), 1)[0];
    const pointPrefix = i === 0 ? p : pick(PREFIXES, p);
    const pointMiddle = i === 0 ? m : pick(MIDDLES, m);
    const pointEnd = i === 0 ? e : pick(ENDINGS, e);
    points.push(template(pointPrefix, pointMiddle, pointEnd));
  }
  const summary = SUMMARY_TEMPLATES[randomInt(SUMMARY_TEMPLATES.length)](p, m, e);
  const eyebrow = pick(EYEBROWS);
  const page = String(1 + randomInt(9)).padStart(2, '0');
  const progress = 48 + randomInt(45);
  return Object.freeze({ title, subtitle, points: Object.freeze(points), summary, eyebrow, page, progress });
}

export function buildBuzzwordText(deck) {
  if (!deck) return '';
  return [
    `【${deck.title}】`,
    deck.subtitle,
    `1. ${deck.points[0]}`,
    `2. ${deck.points[1]}`,
    `3. ${deck.points[2]}`,
    `总结：${deck.summary}`,
    '（汇报人：大肥鱼 · 首席摸鱼官｜纯属一本正经胡说八道）'
  ].join('\n');
}

const TEMPLATE = `
  <div class="mod-bz">
    <div class="mod-bz-bar">
      <div class="mod-bz-bar__copy">
        <span class="mod-bz-kicker">BUZZ_WORD // SYNERGY_DECK</span>
        <p class="mod-bz-sub">三组词库随机拼接：标题、副标题、三条要点，配一张 16:9 假 PPT 封面。</p>
      </div>
      <div class="mod-bz-actions">
        <button type="button" class="mod-bz-btn mod-bz-btn--primary" data-bz-go>换一页</button>
        <button type="button" class="mod-bz-btn" data-bz-copy>复制全文</button>
      </div>
    </div>

    <div class="mod-bz-slide" data-bz-slide>
      <div class="mod-bz-slide__top">
        <span>LOOSECK CONSULTING · 2026 Q4</span>
        <span>PAGE <b data-bz-page>01</b></span>
      </div>
      <div class="mod-bz-slide__body">
        <span class="mod-bz-slide__eyebrow" data-bz-eyebrow>战略赋能汇报</span>
        <h3 class="mod-bz-slide__title" data-bz-title></h3>
        <p class="mod-bz-slide__subtitle" data-bz-subtitle></p>
        <ul class="mod-bz-points" data-bz-points>
          <li></li><li></li><li></li>
        </ul>
      </div>
      <div class="mod-bz-slide__foot">
        <span>汇报人：大肥鱼 · 首席摸鱼官</span>
        <span class="mod-bz-slide__progress" aria-hidden="true"><i data-bz-progress></i></span>
        <span class="mod-bz-slide__confidential">仅供群内装专家</span>
      </div>
    </div>

    <div class="mod-bz-output">
      <div class="mod-bz-output__head">
        <span>完整文案 · 可直接复制发群</span>
        <span class="mod-bz-output__tag">COPY READY</span>
      </div>
      <p class="mod-bz-text" data-bz-text></p>
    </div>

    <p class="mod-bz-status" data-bz-status role="status" aria-live="polite">词库已就绪 · 点「换一页」开始批发黑话</p>
    <p class="mod-bz-note">纯文本 + CSS 假封面，不生成图片、不联网、不保存记录；所有专业术语均为本地随机拼接，请勿真的拿去汇报。</p>
  </div>
`;

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-bz');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const goBtn = root.querySelector('[data-bz-go]');
  const copyBtn = root.querySelector('[data-bz-copy]');
  const slide = root.querySelector('[data-bz-slide]');
  const pageEl = root.querySelector('[data-bz-page]');
  const eyebrowEl = root.querySelector('[data-bz-eyebrow]');
  const titleEl = root.querySelector('[data-bz-title]');
  const subtitleEl = root.querySelector('[data-bz-subtitle]');
  const pointEls = Array.from(root.querySelectorAll('[data-bz-points] li'));
  const progressEl = root.querySelector('[data-bz-progress]');
  const textEl = root.querySelector('[data-bz-text]');
  const statusEl = root.querySelector('[data-bz-status]');

  let current = null;
  let lastTitle = '';

  function setStatus(text, tone = 'idle') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
    pulseStatus(statusEl);
  }

  function render(deck, animate = false) {
    current = deck;
    pageEl.textContent = deck.page;
    eyebrowEl.textContent = deck.eyebrow;
    titleEl.textContent = deck.title;
    subtitleEl.textContent = deck.subtitle;
    deck.points.forEach((point, i) => {
      if (pointEls[i]) pointEls[i].textContent = point;
    });
    progressEl.style.width = `${deck.progress}%`;
    textEl.textContent = buildBuzzwordText(deck);
    root.dataset.progress = String(deck.progress);

    if (animate && !prefersReducedMotion()) {
      if (typeof slide.animate === 'function') {
        slide.animate(
          [
            { opacity: 0, transform: 'translateY(8px) scale(0.985)' },
            { opacity: 1, transform: 'translateY(0) scale(1)' }
          ],
          { duration: 220, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
      if (typeof progressEl.animate === 'function') {
        progressEl.animate(
          [{ transform: 'scaleX(0.25)', transformOrigin: 'left center' }, { transform: 'scaleX(1)', transformOrigin: 'left center' }],
          { duration: 260, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
      pointEls.forEach((li, i) => {
        if (typeof li.animate !== 'function') return;
        li.animate(
          [
            { opacity: 0, transform: 'translateX(-5px)' },
            { opacity: 1, transform: 'translateX(0)' }
          ],
          { duration: 180, delay: i * 40, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)', fill: 'backwards' }
        );
      });
    }
  }

  function generate(announce = true, playSound = true) {
    let deck = generateBuzzword();
    let guard = 0;
    while (deck.title === lastTitle && guard < 6) {
      deck = generateBuzzword();
      guard += 1;
    }
    lastTitle = deck.title;
    render(deck, announce);
    if (announce) {
      setStatus('已换一页 · 这套黑话拿去群里装专家刚刚好', 'ok');
    }
    if (playSound) sound('lever');
  }

  goBtn.addEventListener('click', () => generate(true, true), { signal });

  copyBtn.addEventListener('click', async () => {
    const text = buildBuzzwordText(current);
    if (!text) return;
    const ok = await copyText(text);
    copyBtn.textContent = ok ? '已复制 ✓' : '复制失败';
    copyBtn.dataset.copied = ok ? 'true' : 'false';
    if (ok) sound('copyOk');
    setStatus(ok ? '已复制，可直接发群里装专家' : '复制失败，请手动选中下方文案复制', ok ? 'ok' : 'error');
    timers.set(() => {
      if (!abort.signal.aborted) {
        copyBtn.textContent = '复制全文';
        copyBtn.dataset.copied = 'false';
      }
    }, 1600);
  }, { signal });

  generate(false, false);

  return () => {
    abort.abort();
    timers.clearAll();
    host.replaceChildren();
  };
}
