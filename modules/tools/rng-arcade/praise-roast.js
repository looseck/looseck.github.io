/* --------------------------------------------------------------------------
   Cabinet: 赛博夸夸 / 吐槽机 (PEP_TALK.EXE)
   Local-only copy splicer: picks a subject, joins it with a random template
   from the praise or roast bank, avoids repeating the recent 8 lines, and
   copies the result. The subject is never stored or sent anywhere.
   -------------------------------------------------------------------------- */

import { bindSegmented, createTimers, pulseStatus, randomInt, prefersReducedMotion, copyText } from './util.js';

export const id = 'praise-roast';

export const RECENT_LIMIT = 8;
export const DEFAULT_SUBJECT = '大肥鱼';

export const PRAISE_LINES = Object.freeze([
  (s) => `${s}今天的状态，简直是满格电量的赛博锦鲤。`,
  (s) => `${s}往工位一坐，周围的 Bug 都自觉退散了三米。`,
  (s) => `确认过眼神，${s}是那种把周报写成爽文的人。`,
  (s) => `${s}的摸鱼姿势已经达到艺术展级别，建议原地申遗。`,
  (s) => `今日份好运正在排队找${s}，请保持手机畅通。`,
  (s) => `${s}一出手，复杂需求自动降级成一句话。`,
  (s) => `别看${s}表面平静，其实脑子里已经开了八个增效窗口。`,
  (s) => `大肥鱼宣布：${s}是今天最稳定、最优雅的算力核心。`,
  (s) => `${s}的存在本身，就是对“内耗”两个字的降维打击。`,
  (s) => `如果靠谱有实体，大概会长成${s}这样。`,
  (s) => `${s}今天的电量显示 100%，连摸鱼都摸得理直气壮。`,
  (s) => `建议把${s}的今日状态打印出来，贴在全组工位上当护身符。`,
  (s) => `${s}不是在解决问题，就是在去解决问题的路上顺手救了全组。`,
  (s) => `经检测，${s}的嘴替含金量超标，建议直接申报年度最佳队友。`,
  (s) => `${s}今天宜被夸、宜准点下班、宜多喝一杯奶茶。`,
  (s) => `${s}敲一下键盘，需求文档都开始自动排版了。`,
  (s) => `别人靠咖啡续命，${s}靠一口气就能把 Today 清成 Done。`,
  (s) => `今日气象：${s}所在区域晴，局部有彩虹屁。`
]);

export const ROAST_LINES = Object.freeze([
  (s) => `${s}今天的专注力，大概跟加载到 99% 的进度条一样感人。`,
  (s) => `${s}不是不想上班，只是身体和灵魂还在分别通勤。`,
  (s) => `经检测，${s}的拖延症已经升级成赛博养生模式。`,
  (s) => `${s}的待办列表很有想法，可惜${s}本人不太想理它。`,
  (s) => `别问${s}今天干了什么，问就是在给大脑做碎片整理。`,
  (s) => `${s}的精力条显示：上午满格，下午省电，晚上突然精神。`,
  (s) => `建议给${s}的工位装个散热器，毕竟一开会就 CPU 干烧。`,
  (s) => `${s}今天最大的成就，是把“马上做”成功改成了“稍后处理”。`,
  (s) => `${s}的摸鱼技术已经闭环，唯一没闭环的是${s}的 KPI。`,
  (s) => `别人上班叫搬砖，${s}上班叫带薪观察人类。`,
  (s) => `${s}的脑子今天已开启省流模式，只加载到了午饭吃什么。`,
  (s) => `跟${s}谈效率有点早，先问问${s}的咖啡续上没有。`,
  (s) => `${s}不是摸鱼，只是在给公司节省电费。`,
  (s) => `${s}今天的行动力，需要先完成一次开机自检才能使用。`,
  (s) => `老板画的饼${s}没吃，${s}画的摸鱼大饼倒是越画越圆。`,
  (s) => `经核实，${s}今天的状态属于“人已到岗，魂在缓冲”。`,
  (s) => `${s}把“收到”发得铿锵有力，然后把任务默默供了起来。`,
  (s) => `${s}的工位看起来风平浪静，其实下面已经藏了一片精神鱼塘。`,
  (s) => `提醒${s}：今天已经很努力地假装努力了，记得喝口水。`,
  (s) => `${s}的摸鱼指数稳定发挥，唯一在卷的是${s}的愧疚感。`
]);

export function cleanSubject(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 12);
  return text || DEFAULT_SUBJECT;
}

export function pickLine(mode, recent = []) {
  const bank = mode === 'roast' ? ROAST_LINES : PRAISE_LINES;
  const blocked = new Set(recent);
  const candidates = [];
  for (let i = 0; i < bank.length; i += 1) {
    if (!blocked.has(i)) candidates.push(i);
  }
  const pool = candidates.length ? candidates : bank.map((_, index) => index);
  const index = pool[randomInt(pool.length)];
  return { index, render: bank[index] };
}

const TEMPLATE = `
  <div class="mod-pr">
    <div class="mod-pr-bar">
      <div class="mod-pr-modes" role="group" aria-label="夸夸或吐槽模式">
        <button type="button" class="mod-pr-mode" data-pr-mode="praise" aria-pressed="true">夸夸</button>
        <button type="button" class="mod-pr-mode" data-pr-mode="roast" aria-pressed="false">吐槽</button>
      </div>
      <label class="mod-pr-field">
        <span>称呼 / 对象</span>
        <input type="text" data-pr-name maxlength="12" value="${DEFAULT_SUBJECT}" placeholder="想夸或吐槽谁" autocomplete="off" enterkeyhint="go">
      </label>
    </div>

    <div class="mod-pr-stage" data-pr-stage data-tone="praise">
      <div class="mod-pr-quote" data-pr-quote>
        <div class="mod-pr-quote__top">
          <span class="mod-pr-kicker" data-pr-kicker>PEP_TALK // PRAISE_ENGINE</span>
          <span class="mod-pr-stamp" data-pr-stamp>赛博嘴替</span>
        </div>
        <p class="mod-pr-result" data-pr-result aria-live="polite"></p>
        <div class="mod-pr-quote__foot">
          <span data-pr-mode-label>夸夸模式</span>
          <span>LOCAL WORD BANK · 0 UPLOAD</span>
        </div>
      </div>
    </div>

    <div class="mod-pr-actions">
      <button type="button" class="mod-pr-btn mod-pr-btn--primary" data-pr-go>换一句</button>
      <button type="button" class="mod-pr-btn" data-pr-copy>复制文案</button>
    </div>

    <p class="mod-pr-status" data-pr-status role="status" aria-live="polite">本地词库已就绪 · 换一句试试</p>
    <p class="mod-pr-note">全部在本机词库拼接，不联网、不保存输入；吐槽只做打工人自嘲，不做人身攻击。</p>
  </div>
`;

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-pr');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const modeButtons = Array.from(root.querySelectorAll('[data-pr-mode]'));
  const modeSegment = bindSegmented(root.querySelector('.mod-pr-modes'), modeButtons, { signal });
  const nameInput = root.querySelector('[data-pr-name]');
  const stage = root.querySelector('[data-pr-stage]');
  const quote = root.querySelector('[data-pr-quote]');
  const kickerEl = root.querySelector('[data-pr-kicker]');
  const stampEl = root.querySelector('[data-pr-stamp]');
  const resultEl = root.querySelector('[data-pr-result]');
  const modeLabelEl = root.querySelector('[data-pr-mode-label]');
  const goBtn = root.querySelector('[data-pr-go]');
  const copyBtn = root.querySelector('[data-pr-copy]');
  const statusEl = root.querySelector('[data-pr-status]');

  let mode = 'praise';
  const recent = { praise: [], roast: [] };
  let currentText = '';

  function setStatus(text, tone = 'idle') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
    pulseStatus(statusEl);
  }

  function generate(announce = true, playSound = true) {
    const subject = cleanSubject(nameInput.value);
    const picked = pickLine(mode, recent[mode]);
    currentText = picked.render(subject);
    recent[mode].push(picked.index);
    if (recent[mode].length > RECENT_LIMIT) recent[mode].shift();

    stage.dataset.tone = mode;
    kickerEl.textContent = mode === 'roast' ? 'PEP_TALK // ROAST_ENGINE' : 'PEP_TALK // PRAISE_ENGINE';
    modeLabelEl.textContent = mode === 'roast' ? '吐槽模式' : '夸夸模式';
    resultEl.textContent = currentText;
    stampEl.textContent = '赛博嘴替';

    if (!prefersReducedMotion() && typeof resultEl.animate === 'function') {
      resultEl.animate(
        [
          { opacity: 0, transform: 'translateY(7px) scale(0.985)' },
          { opacity: 1, transform: 'translateY(0) scale(1)' }
        ],
        { duration: 220, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
      );
    }
    if (!prefersReducedMotion() && typeof quote.animate === 'function') {
      quote.animate(
        [
          { transform: 'rotate(0deg)' },
          { transform: mode === 'roast' ? 'rotate(-0.45deg)' : 'rotate(0.45deg)', offset: 0.35 },
          { transform: 'rotate(0deg)' }
        ],
        { duration: 240, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
      );
    }
    if (announce) {
      setStatus(mode === 'roast' ? '已吐槽 · 火力控制在安全范围' : '已夸夸 · 彩虹屁已送达', 'ok');
    }
    if (playSound) sound(mode === 'roast' ? 'reelStop' : 'pickReveal');
  }

  function setMode(next) {
    const target = next === 'roast' ? 'roast' : 'praise';
    if (target === mode) return;
    mode = target;
    modeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.prMode === mode)));
    root.dataset.mode = mode;
    if (modeSegment) modeSegment.move();
    generate(false, false);
    sound('toggleOn');
    setStatus(mode === 'roast' ? '已切到吐槽模式' : '已切到夸夸模式', 'idle');
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.prMode), { signal });
  });

  goBtn.addEventListener('click', () => generate(true, true), { signal });

  nameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      generate(true, true);
    }
  }, { signal });

  copyBtn.addEventListener('click', async () => {
    if (!currentText) return;
    const ok = await copyText(currentText);
    copyBtn.textContent = ok ? '已复制 ✓' : '复制失败';
    copyBtn.dataset.copied = ok ? 'true' : 'false';
    if (ok) sound('copyOk');
    setStatus(ok ? '文案已复制，可直接发群里' : '复制失败，请手动选中文案复制', ok ? 'ok' : 'error');
    timers.set(() => {
      if (!abort.signal.aborted) {
        copyBtn.textContent = '复制文案';
        copyBtn.dataset.copied = 'false';
      }
    }, 1600);
  }, { signal });

  root.dataset.mode = mode;
  generate(false, false);

  return () => {
    abort.abort();
    timers.clearAll();
    modeSegment?.destroy?.();
    host.replaceChildren();
  };
}
