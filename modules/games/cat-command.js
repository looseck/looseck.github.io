/* ==========================================================================
   CAT_COMMAND.EXE — 猫令如山
   2D 3/4 俯视轻策略小游戏：人不是遥控器，指令是请求。
   - 软糖 Q 版 + 粗描边贴纸风 Canvas 2D，分件姿态 + 程序化次级动作
   - 七种操作：指责 / 鼓励 / 奖励 / 抱猫过去 / 指向 / 丢物 / 拍物
   - 猫 8 种回应，鼠 5 种情绪；9 关守夜 + 本地最佳星级
   - 全部动作音效由 Web Audio 实时合成（含高频噪声哈气）
   ========================================================================== */

import { prefersReducedMotion } from '../../shared/dom.js';
import { readJSON, writeJSON } from '../../shared/storage.js';
import { createCatAudio } from './cat-command-audio.js';
import { createRenderer, PROP_LAYOUT, PATTABLE_IDS } from './cat-command-render.js';

export const id = 'cat-command';
export const title = '猫令如山';
export const status = 'available';
export const RECORDS_KEY = 'mod-cat-command-records-v1';

export const MICE_TYPES = Object.freeze({
  thief: {
    label: '小贼鼠', walk: 0.115, flee: 0.20, bites: 2, biteEvery: 1.95, decay: 4.2,
    callEvery: 0, foodSpot: { x: 0.645, y: 0.59 }
  },
  squeaker: {
    label: '机灵鼠', walk: 0.13, flee: 0.215, bites: 1, biteEvery: 1.7, decay: 4.0,
    callEvery: 5.2, foodSpot: { x: 0.49, y: 0.78 }
  },
  bruiser: {
    label: '大鼠', walk: 0.10, flee: 0.17, bites: 2, biteEvery: 2.2, decay: 2.8,
    callEvery: 0, foodSpot: { x: 0.665, y: 0.6 }
  }
});

export const LEVELS = Object.freeze([
  {
    id: 'cat-01', chapter: '第一章 · 厨房第一夜', chapterShort: '第一夜', name: '第一只小贼',
    intro: '一只小贼鼠盯上了餐桌上的奶酪。先给它一点颜色看看。',
    target: 1, timeLimit: 60, treats: 2, affinity: 70, maxLoss: 0,
    mice: [{ type: 'thief', at: 1.8 }],
    tip: '选「指向」点鼠洞，让大橘去埋伏；也可以点老鼠，再丢铃铛球吓呆它。'
  },
  {
    id: 'cat-02', chapter: '第一章 · 厨房第一夜', chapterShort: '第二夜', name: '脚步声',
    intro: '今晚来了两只小贼鼠，一只接一只从洞里探头。',
    target: 2, timeLimit: 70, treats: 2, affinity: 70, maxLoss: 0,
    mice: [{ type: 'thief', at: 0.7 }, { type: 'thief', at: 7.6 }],
    tip: '抓完第一只后，大橘会停在原地，记得再次指向鼠洞或老鼠。'
  },
  {
    id: 'cat-03', chapter: '第一章 · 厨房第一夜', chapterShort: '第三夜', name: '机灵鬼',
    intro: '会吱吱大叫的机灵鼠来了。它一叫，同伴会更紧张。',
    target: 2, timeLimit: 75, treats: 2, affinity: 68, maxLoss: 0,
    mice: [{ type: 'thief', at: 0.8 }, { type: 'squeaker', at: 5.4 }],
    tip: '机灵鼠移动更快。拍响马克杯或丢铃铛球，能让它紧张到呆住。'
  },
  {
    id: 'cat-04', chapter: '第二章 · 打翻的牛奶', chapterShort: '第四夜', name: '两只捣蛋鬼',
    intro: '两只小贼鼠几乎同时出洞，还有一只机灵鼠在后面望风。',
    target: 3, timeLimit: 95, treats: 3, affinity: 66, maxLoss: 1,
    mice: [{ type: 'thief', at: 0.6 }, { type: 'thief', at: 1.5 }, { type: 'thief', at: 5.8 }, { type: 'squeaker', at: 6.8 }],
    tip: '同时出洞时先盯住一只，用拍物或丢物把另一只吓呆，再逐个击破。'
  },
  {
    id: 'cat-05', chapter: '第二章 · 打翻的牛奶', chapterShort: '第五夜', name: '大块头',
    intro: '一只戴红领巾的大鼠混进来了。它不怕埋伏，除非先把它吓呆。',
    target: 3, timeLimit: 100, treats: 3, affinity: 65, maxLoss: 1,
    mice: [{ type: 'thief', at: 0.7 }, { type: 'bruiser', at: 1.9 }, { type: 'thief', at: 5.9 }, { type: 'squeaker', at: 7.0 }],
    tip: '大鼠没呆住时会反击。先用响声把它的紧张值堆到 100，再让大橘扑击。'
  },
  {
    id: 'cat-06', chapter: '第二章 · 打翻的牛奶', chapterShort: '第六夜', name: '夜半合唱',
    intro: '机灵鼠带着大鼠来偷奶酪，厨房里马上要热闹了。',
    target: 3, timeLimit: 105, treats: 3, affinity: 64, maxLoss: 1,
    mice: [{ type: 'squeaker', at: 0.6 }, { type: 'bruiser', at: 1.7 }, { type: 'thief', at: 5.6 }, { type: 'thief', at: 6.5 }],
    tip: '鼓励能提高专注度，让大橘走得更快；别连续刷，会递减。'
  },
  {
    id: 'cat-07', chapter: '第三章 · 深夜厨房大作战', chapterShort: '第七夜', name: '四鼠夜袭',
    intro: '四只老鼠分成两拨摸进厨房，奶酪和蛋糕都危在旦夕。',
    target: 4, timeLimit: 115, treats: 3, affinity: 62, maxLoss: 1,
    mice: [{ type: 'thief', at: 0.5 }, { type: 'squeaker', at: 1.1 }, { type: 'thief', at: 5.2 }, { type: 'bruiser', at: 6.2 }, { type: 'squeaker', at: 7.0 }],
    tip: '抱猫过去可以直接把大橘送到老鼠附近，但落地声会惊动老鼠。'
  },
  {
    id: 'cat-08', chapter: '第三章 · 深夜厨房大作战', chapterShort: '第八夜', name: '连环反击',
    intro: '两只大鼠打头阵，两只机灵鼠在后面吱吱叫。稳住默契！',
    target: 4, timeLimit: 120, treats: 3, affinity: 60, maxLoss: 1,
    mice: [{ type: 'bruiser', at: 0.6 }, { type: 'bruiser', at: 1.4 }, { type: 'squeaker', at: 5.2 }, { type: 'squeaker', at: 6.1 }, { type: 'thief', at: 6.9 }],
    tip: '默契低于 45 时，大橘会哈气甚至反抗；及时鼓励或奖励小鱼干。'
  },
  {
    id: 'cat-09', chapter: '第三章 · 深夜厨房大作战', chapterShort: '第九夜', name: '守夜之王',
    intro: '最后一夜。六只老鼠轮番上阵，守住这块奶酪，也守住大橘的信任。',
    target: 5, timeLimit: 130, treats: 3, affinity: 58, maxLoss: 1,
    mice: [{ type: 'thief', at: 0.5 }, { type: 'squeaker', at: 1.1 }, { type: 'bruiser', at: 1.9 }, { type: 'thief', at: 6.1 }, { type: 'bruiser', at: 7.1 }, { type: 'thief', at: 7.9 }],
    tip: '先处理会叫的机灵鼠和会反击的大鼠，小贼鼠可以用埋伏或扑击收尾。'
  }
]);

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(Number(seconds) || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function computeStars({ foodLost = 0, timeLeft = 0, timeLimit = 1, affinity = 0 } = {}) {
  const limit = Math.max(1, Number(timeLimit) || 1);
  if (foodLost === 0 && affinity >= 55 && timeLeft >= limit * 0.32) return 3;
  if (foodLost === 0 || (affinity >= 50 && timeLeft >= limit * 0.2)) return 2;
  return 1;
}

export function normalizeRecords(raw) {
  const base = { v: 1, sound: true, unlocked: 1, best: {} };
  if (!raw || typeof raw !== 'object') return base;
  base.sound = raw.sound !== false;
  const unlocked = Number.parseInt(raw.unlocked, 10);
  base.unlocked = clamp(Number.isFinite(unlocked) ? unlocked : 1, 1, LEVELS.length);
  if (raw.best && typeof raw.best === 'object') {
    LEVELS.forEach((level) => {
      const entry = raw.best[level.id];
      if (!entry || typeof entry !== 'object') return;
      const stars = clamp(Number.parseInt(entry.stars, 10) || 0, 0, 3);
      const bestLeft = Math.max(0, Number(entry.bestLeft) || 0);
      const plays = Math.max(0, Number.parseInt(entry.plays, 10) || 0);
      if (stars > 0 || plays > 0) base.best[level.id] = { stars, bestLeft: Number(bestLeft.toFixed(1)), plays };
    });
  }
  return base;
}

export function levelById(levelId) {
  return LEVELS.find((level) => level.id === levelId) || null;
}

/* --------------------------------------------------------------------------
   Template
   -------------------------------------------------------------------------- */

function template() {
  const levelCards = LEVELS.map((level, index) => `
    <button class="mod-catcmd-level" type="button" data-level="${level.id}" data-index="${index}">
      <span class="mod-catcmd-level__no">${String(index + 1).padStart(2, '0')}</span>
      <span class="mod-catcmd-level__body">
        <span class="mod-catcmd-level__chapter">${level.chapterShort}</span>
        <strong class="mod-catcmd-level__name">${level.name}</strong>
        <span class="mod-catcmd-level__meta">抓 ${level.target} 只 · ${formatTime(level.timeLimit)}</span>
      </span>
      <span class="mod-catcmd-level__side">
        <span class="mod-catcmd-level__stars" data-level-stars></span>
        <span class="mod-catcmd-level__lock" data-level-lock hidden>未解锁</span>
      </span>
    </button>
  `).join('');

  return `
  <div class="mod-catcmd-root" data-view="home">
    <section class="mod-catcmd-home" data-home aria-label="猫令如山关卡">
      <div class="mod-catcmd-hero">
        <div class="mod-catcmd-hero__copy">
          <p class="mod-catcmd-kicker">CAT_COMMAND.EXE // NIGHT WATCH</p>
          <h3 class="mod-catcmd-hero__title">今晚，听猫的。</h3>
          <p class="mod-catcmd-hero__desc">你是厨房里的守夜人，不是遥控器。指着老鼠、拍拍杯子、丢个铃铛球，把紧张的小贼吓到「呆住」，再让大橘扑上去——但别忘了，指令只是请求，大橘也有脾气。</p>
          <div class="mod-catcmd-hero__actions">
            <button class="mod-catcmd-btn mod-catcmd-btn--primary" type="button" data-start>开始守夜</button>
            <span class="mod-catcmd-progress" data-progress-copy>已守下 0 / 9 夜</span>
          </div>
        </div>
        <div class="mod-catcmd-hero__art" aria-hidden="true">
          <img src="assets/covers/cat-command.svg" alt="" width="400" height="225" loading="lazy" decoding="async">
        </div>
      </div>

      <div class="mod-catcmd-home__grid">
        <div class="mod-catcmd-guide" aria-label="守夜诀窍">
          <p class="mod-catcmd-block-title">HOW_TO // 守夜诀窍</p>
          <ol class="mod-catcmd-guide__list">
            <li><b>指向</b><span>点老鼠让大橘盯住；点鼠洞让它埋伏；点猫是摸摸。</span></li>
            <li><b>响声</b><span>丢铃铛球或拍响物品，紧张值满 100 老鼠就会呆住。</span></li>
            <li><b>默契</b><span>鼓励、奖励小鱼干能安抚大橘；指责会让它哈气甚至反抗。</span></li>
          </ol>
          <p class="mod-catcmd-guide__foot">七种指令 · 九夜守夜 · 全部本地运行，音效实时合成</p>
        </div>
        <div class="mod-catcmd-levels" data-levels aria-label="选择关卡">${levelCards}</div>
      </div>
    </section>

    <section class="mod-catcmd-play" data-play hidden aria-label="守夜对局">
      <div class="mod-catcmd-playhead">
        <button class="mod-catcmd-iconbtn" type="button" data-back-levels aria-label="返回关卡选择">← 关卡</button>
        <div class="mod-catcmd-playhead__title">
          <strong data-level-name>第一夜 · 第一只小贼</strong>
          <span data-level-goal>抓住 1 只小贼鼠</span>
        </div>
        <button class="mod-catcmd-iconbtn mod-catcmd-sound" type="button" data-sound aria-pressed="true" aria-label="关闭游戏音效" title="关闭游戏音效">
          <span aria-hidden="true">♪</span><span data-sound-label>音效 开</span>
        </button>
      </div>

      <div class="mod-catcmd-layout">
        <div class="mod-catcmd-main">
          <div class="mod-catcmd-hud" aria-label="守夜状态">
            <div class="mod-catcmd-hud__item"><span>目标</span><b data-hud-goal>0 / 1</b></div>
            <div class="mod-catcmd-hud__item"><span>倒计时</span><b data-hud-time>01:00</b></div>
            <div class="mod-catcmd-hud__item mod-catcmd-hud__item--bar"><span>默契</span><div class="mod-catcmd-bar"><i data-bar-affinity></i></div><b data-hud-affinity>70</b></div>
            <div class="mod-catcmd-hud__item mod-catcmd-hud__item--bar"><span>专注</span><div class="mod-catcmd-bar mod-catcmd-bar--focus"><i data-bar-focus></i></div><b data-hud-focus>62</b></div>
            <div class="mod-catcmd-hud__item"><span>小鱼干</span><b data-hud-treats>2</b></div>
          </div>

          <div class="mod-catcmd-stage" data-stage data-mode="point">
            <canvas class="mod-catcmd-canvas" data-canvas role="img" aria-label="夜晚的奶油色厨房：大橘猫在中间准备抓偷奶酪的小老鼠"></canvas>
            <div class="mod-catcmd-toast" data-toast role="status" aria-live="polite"></div>

            <div class="mod-catcmd-overlay" data-result hidden>
              <div class="mod-catcmd-card mod-catcmd-card--result" role="dialog" aria-modal="false" aria-labelledby="mod-catcmd-result-title">
                <p class="mod-catcmd-kicker" data-result-kicker>WATCH CLEARED</p>
                <h3 id="mod-catcmd-result-title" data-result-title>守夜成功</h3>
                <div class="mod-catcmd-stars" data-result-stars aria-label="本局星级"></div>
                <p class="mod-catcmd-card__copy" data-result-copy></p>
                <dl class="mod-catcmd-stats">
                  <div><dt>抓住</dt><dd data-result-catches>1 / 1</dd></div>
                  <div><dt>守住奶酪</dt><dd data-result-food>0 口</dd></div>
                  <div><dt>剩余时间</dt><dd data-result-time>00:00</dd></div>
                  <div><dt>默契</dt><dd data-result-affinity>70</dd></div>
                </dl>
                <div class="mod-catcmd-card__actions">
                  <button class="mod-catcmd-btn mod-catcmd-btn--primary" type="button" data-result-next>下一关</button>
                  <button class="mod-catcmd-btn" type="button" data-result-retry>再守一次</button>
                  <button class="mod-catcmd-btn mod-catcmd-btn--ghost" type="button" data-result-levels>选择关卡</button>
                </div>
              </div>
            </div>

            <div class="mod-catcmd-overlay" data-pause hidden>
              <div class="mod-catcmd-card" role="dialog" aria-modal="false" aria-labelledby="mod-catcmd-pause-title">
                <p class="mod-catcmd-kicker">WATCH PAUSED</p>
                <h3 id="mod-catcmd-pause-title">守夜暂停</h3>
                <p class="mod-catcmd-card__copy" data-pause-copy>大橘在原地等你回来。</p>
                <div class="mod-catcmd-card__actions">
                  <button class="mod-catcmd-btn mod-catcmd-btn--primary" type="button" data-pause-resume>继续守夜</button>
                  <button class="mod-catcmd-btn mod-catcmd-btn--ghost" type="button" data-pause-quit>返回关卡</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <aside class="mod-catcmd-console" aria-label="指令面板">
          <div class="mod-catcmd-status">
            <p class="mod-catcmd-block-title">CAT_STATUS // 大橘</p>
            <strong class="mod-catcmd-status__name" data-cat-state>大橘 · 等待指令</strong>
            <p class="mod-catcmd-status__hint" data-mode-hint>点老鼠锁定、点洞口埋伏、点东西让大橘过去看看；点大橘是摸摸。</p>
          </div>

          <div class="mod-catcmd-dock">
            <div class="mod-catcmd-dock__head"><span>猫猫指令</span><em>直接生效</em></div>
            <div class="mod-catcmd-dock__row mod-catcmd-dock__row--cat">
              <button type="button" data-command="scold" title="快捷键 1"><span class="mod-catcmd-cmd__ico" aria-hidden="true">!</span><b>指责</b><i>1</i></button>
              <button type="button" data-command="cheer" title="快捷键 2"><span class="mod-catcmd-cmd__ico" aria-hidden="true">♥</span><b>鼓励</b><i>2</i></button>
              <button type="button" data-command="reward" title="快捷键 3"><span class="mod-catcmd-cmd__ico" aria-hidden="true">◆</span><b>奖励</b><em data-reward-count>×2</em><i>3</i></button>
              <button type="button" data-command="carry" data-mode-btn="carry" aria-pressed="false" title="快捷键 4"><span class="mod-catcmd-cmd__ico" aria-hidden="true">抱</span><b>抱猫</b><i>4</i></button>
            </div>
            <div class="mod-catcmd-dock__head"><span>物品指令</span><em data-mode-label>当前：指向</em></div>
            <div class="mod-catcmd-dock__row mod-catcmd-dock__row--object">
              <button type="button" data-command="point" data-mode-btn="point" aria-pressed="true" title="快捷键 5"><b>指向</b><i>5</i></button>
              <button type="button" data-command="throw" data-mode-btn="throw" aria-pressed="false" title="快捷键 6"><b>丢物</b><i>6</i></button>
              <button type="button" data-command="pat" data-mode-btn="pat" aria-pressed="false" title="快捷键 7"><b>拍物</b><i>7</i></button>
            </div>
          </div>

          <div class="mod-catcmd-log">
            <p class="mod-catcmd-block-title">NIGHT_LOG // 夜班日志</p>
            <ul data-log aria-live="polite"></ul>
          </div>
        </aside>
      </div>
    </section>
  </div>`;
}

/* --------------------------------------------------------------------------
   Mount
   -------------------------------------------------------------------------- */

export function mount(root, context = {}) {
  const controller = new AbortController();
  if (context.signal) {
    if (context.signal.aborted) controller.abort();
    else context.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const { signal } = controller;

  root.innerHTML = template();
  const $ = (selector) => root.querySelector(selector);
  const $$ = (selector) => Array.from(root.querySelectorAll(selector));
  const els = {
    home: $('[data-home]'),
    play: $('[data-play]'),
    start: $('[data-start]'),
    progressCopy: $('[data-progress-copy]'),
    levels: $('[data-levels]'),
    levelName: $('[data-level-name]'),
    levelGoal: $('[data-level-goal]'),
    stage: $('[data-stage]'),
    canvas: $('[data-canvas]'),
    sound: $('[data-sound]'),
    soundLabel: $('[data-sound-label]'),
    back: $('[data-back-levels]'),
    hudGoal: $('[data-hud-goal]'),
    hudTime: $('[data-hud-time]'),
    hudAffinity: $('[data-hud-affinity]'),
    hudFocus: $('[data-hud-focus]'),
    hudTreats: $('[data-hud-treats]'),
    barAffinity: $('[data-bar-affinity]'),
    barFocus: $('[data-bar-focus]'),
    rewardCount: $('[data-reward-count]'),
    catState: $('[data-cat-state]'),
    modeHint: $('[data-mode-hint]'),
    modeLabel: $('[data-mode-label]'),
    toast: $('[data-toast]'),
    log: $('[data-log]'),
    result: $('[data-result]'),
    resultKicker: $('[data-result-kicker]'),
    resultTitle: $('[data-result-title]'),
    resultStars: $('[data-result-stars]'),
    resultCopy: $('[data-result-copy]'),
    resultCatches: $('[data-result-catches]'),
    resultFood: $('[data-result-food]'),
    resultTime: $('[data-result-time]'),
    resultAffinity: $('[data-result-affinity]'),
    resultNext: $('[data-result-next]'),
    resultRetry: $('[data-result-retry]'),
    resultLevels: $('[data-result-levels]'),
    pause: $('[data-pause]'),
    pauseCopy: $('[data-pause-copy]'),
    pauseResume: $('[data-pause-resume]'),
    pauseQuit: $('[data-pause-quit]')
  };

  let records = normalizeRecords(readJSON(RECORDS_KEY, null));
  let disposed = false;
  const reducedMedia = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const state = {
    view: 'home',
    phase: 'idle',
    paused: false,
    pauseReason: '',
    levelIndex: 0,
    level: LEVELS[0],
    mode: 'point',
    catches: 0,
    foodLost: 0,
    timeLeft: 60,
    elapsed: 0,
    affinity: 70,
    focus: 62,
    treats: 2,
    mice: [],
    queue: [],
    nextMouseId: 1,
    projectiles: [],
    effects: [],
    logs: [],
    lastCheerAt: -99,
    cheerChain: 0,
    lastThrowAt: -99,
    targetedMouseId: 0,
    hoverProp: null,
    pointer: { x: 0.5, y: 0.7, inside: false },
    drag: { active: false, latched: false, moved: false, startPx: null, offset: { x: 0, y: 0 } },
    finishTimer: 0,
    finishOutcome: '',
    lastResult: null,
    shake: 0,
    holeAlert: 0,
    reduced: Boolean(prefersReducedMotion()),
    visualTime: 0
  };
  const props = Object.fromEntries(Object.keys(PROP_LAYOUT).map((pid) => [pid, { wobble: 0 }]));
  const view = { W: 1, H: 1, minDim: 1, dpr: 1, catR: 1, mouseBaseR: 1 };
  let cat = null;
  let rafId = 0;
  let loopRunning = false;
  let lastTs = 0;
  let toastTimer = 0;
  let resizeObserver = null;
  const timers = new Set();
  const voiceTimers = new Set();

  const audio = createCatAudio({ isMuted: () => records.sound === false });
  const renderer = createRenderer({ canvas: els.canvas });

  /* ------------------------------ small helpers ------------------------------ */
  function schedule(fn, ms) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function scheduleVoice(fn, ms) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      voiceTimers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
    voiceTimers.add(id);
    return id;
  }

  function cancelVoiceTimers() {
    voiceTimers.forEach((timer) => {
      window.clearTimeout(timer);
      timers.delete(timer);
    });
    voiceTimers.clear();
  }

  function clearScheduled() {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    voiceTimers.clear();
  }

  function pxDistance(a, b) {
    return Math.hypot((a.x - b.x) * view.W, (a.y - b.y) * view.H);
  }

  function pounceRange() {
    /* 猫缩小后保持与原来相近的扑击半径（原 catR*3.15 ≈ 230px） */
    return view.catR * 3.35;
  }

  function catSpeed() {
    const focusBoost = 0.42 + state.focus / 520;
    return view.minDim * focusBoost * (state.focus < 30 ? 0.86 : 1);
  }

  function mouseSpeed(mouse, kind) {
    return MICE_TYPES[mouse.type][kind] * view.minDim;
  }

  function moveEntityToward(ent, tx, ty, speedPx, dt) {
    const ax = ent.x * view.W;
    const ay = ent.y * view.H;
    const bx = tx * view.W;
    const by = ty * view.H;
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy);
    if (dist <= Math.max(1.5, speedPx * dt)) {
      ent.x = tx;
      ent.y = ty;
      return true;
    }
    const step = speedPx * dt;
    ent.x += (dx / dist) * step / view.W;
    ent.y += (dy / dist) * step / view.H;
    if (Math.abs(dx) > 2.5) ent.facing = dx >= 0 ? 1 : -1;
    return false;
  }

  function getMouse(mouseId) {
    return state.mice.find((mouse) => mouse.id === mouseId && mouse.state !== 'caught' && mouse.state !== 'escaped') || null;
  }

  function activeMice() {
    return state.mice.filter((mouse) => mouse.state !== 'caught' && mouse.state !== 'escaped');
  }

  function unspawnedCount() {
    return state.queue.filter((entry) => !entry.spawned).length;
  }

  function saveRecords() {
    writeJSON(RECORDS_KEY, records);
  }

  function syncSoundButton() {
    const enabled = records.sound !== false;
    els.sound.setAttribute('aria-pressed', String(enabled));
    els.sound.setAttribute('aria-label', enabled ? '关闭游戏音效' : '开启游戏音效');
    els.sound.title = enabled ? '关闭游戏音效' : '开启游戏音效';
    els.sound.classList.toggle('is-muted', !enabled);
    els.soundLabel.textContent = enabled ? '音效 开' : '音效 关';
  }

  /* ------------------------------ toast / log ------------------------------ */
  function showToast(text, duration = 2300) {
    if (!els.toast) return;
    els.toast.textContent = text;
    els.toast.classList.add('is-show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastTimer = 0;
      els.toast.classList.remove('is-show');
    }, duration);
  }

  function hideToast() {
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = 0;
    els.toast.classList.remove('is-show');
    els.toast.textContent = '';
  }

  function addLog(text) {
    state.logs.unshift(text);
    if (state.logs.length > 5) state.logs.length = 5;
    if (els.log) {
      els.log.replaceChildren(...state.logs.map((line) => {
        const li = document.createElement('li');
        li.textContent = line;
        return li;
      }));
    }
  }

  /* ------------------------------ HUD / status ------------------------------ */
  function setMode(mode, options = {}) {
    state.mode = mode;
    els.stage.dataset.mode = mode;
    $$('[data-mode-btn]').forEach((button) => {
      const active = button.dataset.modeBtn === mode;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });
    const labels = {
      point: '当前：指向',
      throw: '当前：丢物',
      pat: '当前：拍物',
      carry: '当前：抱猫'
    };
    const hints = {
      point: '点老鼠锁定、点洞口埋伏、点东西让大橘过去看看；点大橘是摸摸。',
      throw: '点画面里的地板位置，朝那里丢出铃铛球，落地响声会让附近老鼠紧张。',
      pat: '点马克杯、食盆、铃铛球、纸箱或奶酪盘，把它拍响来吓唬附近的老鼠。',
      carry: '按住大橘拖到想放的位置，或者先点大橘再点地面；默契低时它会挣扎。'
    };
    els.modeLabel.textContent = labels[mode] || labels.point;
    if (!options.silentHint) els.modeHint.textContent = hints[mode] || hints.point;
  }

  function catStatusText() {
    if (!cat) return '大橘 · 等待指令';
    if (cat.carried) return cat.struggle ? '大橘 · 在怀里挣扎' : '大橘 · 乖乖被抱着';
    if (cat.commandLock > 0.05) return cat.action === 'hiss' ? '大橘 · 正在哈气' : cat.action === 'resist' ? '大橘 · 拒绝配合' : '大橘 · 有点害怕';
    switch (cat.action) {
      case 'stalk': return '大橘 · 压低身体盯住目标';
      case 'move': return '大橘 · 正在过去';
      case 'ambush': return '大橘 · 在洞口埋伏';
      case 'pounce': return '大橘 · 扑击！';
      case 'play': return '大橘 · 玩铃铛球';
      case 'sniff': return '大橘 · 闻来闻去';
      case 'eat': return '大橘 · 吃小鱼干';
      case 'success': return '大橘 · 抓到啦！';
      case 'fail': return '大橘 · 扑空了…';
      case 'fear': return '大橘 · 吓了一跳';
      case 'alert': return '大橘 · 警觉中';
      case 'hiss': return '大橘 · 正在哈气';
      case 'resist': return '大橘 · 拒绝配合';
      default: return '大橘 · 等待指令';
    }
  }

  function updateHud() {
    const level = state.level;
    if (!level) return;
    els.hudGoal.textContent = `${state.catches} / ${level.target}`;
    els.hudTime.textContent = formatTime(state.timeLeft);
    els.hudTime.classList.toggle('is-low', state.timeLeft <= 10);
    els.hudAffinity.textContent = String(Math.round(state.affinity));
    els.hudFocus.textContent = String(Math.round(state.focus));
    els.hudTreats.textContent = String(state.treats);
    els.barAffinity.style.width = `${clamp(state.affinity, 0, 100)}%`;
    els.barFocus.style.width = `${clamp(state.focus, 0, 100)}%`;
    els.barAffinity.parentElement.dataset.tone = state.affinity < 45 ? 'low' : state.affinity >= 70 ? 'high' : 'mid';
    els.rewardCount.textContent = `×${state.treats}`;
    const rewardButton = root.querySelector('[data-command="reward"]');
    if (rewardButton) rewardButton.classList.toggle('is-empty', state.treats <= 0);
    els.catState.textContent = catStatusText();
    if (toastTimer === 0 && els.toast && state.phase === 'playing') {
      // keep toast area empty when there is no transient message
    }
  }

  function renderHome() {
    const cleared = LEVELS.filter((level) => (records.best[level.id]?.stars || 0) > 0).length;
    const totalStars = LEVELS.reduce((sum, level) => sum + (records.best[level.id]?.stars || 0), 0);
    let nextIndex = LEVELS.findIndex((level) => (records.best[level.id]?.stars || 0) === 0);
    if (nextIndex < 0 || nextIndex > records.unlocked - 1) nextIndex = Math.min(records.unlocked - 1, LEVELS.length - 1);
    const nextLevel = LEVELS[nextIndex];
    els.start.textContent = cleared === 0 ? `开始守夜 · 第 ${nextIndex + 1} 夜` : `继续守夜 · 第 ${nextIndex + 1} 夜`;
    els.start.dataset.startIndex = String(nextIndex);
    els.progressCopy.textContent = `已守下 ${cleared} / ${LEVELS.length} 夜 · 共 ${totalStars} 颗星`;
    $$('.mod-catcmd-level').forEach((button) => {
      const index = Number(button.dataset.index);
      const level = LEVELS[index];
      const unlocked = index <= records.unlocked - 1;
      const best = records.best[level.id] || { stars: 0 };
      button.disabled = !unlocked;
      button.classList.toggle('is-locked', !unlocked);
      button.classList.toggle('is-cleared', best.stars > 0);
      button.classList.toggle('is-next', index === nextIndex && unlocked);
      button.setAttribute('aria-label', unlocked ? `第 ${index + 1} 夜 ${level.name}，最佳 ${best.stars} 星` : `第 ${index + 1} 夜 ${level.name}，未解锁`);
      const starsEl = button.querySelector('[data-level-stars]');
      if (starsEl) {
        starsEl.innerHTML = [0, 1, 2].map((i) => `<span class="mod-catcmd-star${i < best.stars ? ' is-on' : ''}" aria-hidden="true">★</span>`).join('');
      }
      const lockEl = button.querySelector('[data-level-lock]');
      if (lockEl) lockEl.hidden = unlocked;
    });
  }

  /* ------------------------------ view switching ------------------------------ */
  function showPlayView() {
    state.view = 'play';
    root.dataset.view = 'play';
    els.home.hidden = true;
    els.play.hidden = false;
    window.requestAnimationFrame(() => {
      if (disposed || state.view !== 'play') return;
      ensureCanvasSize();
      render();
    });
  }

  function showHomeView() {
    stopLoop();
    clearScheduled();
    state.view = 'home';
    state.phase = 'idle';
    state.paused = false;
    state.pauseReason = '';
    root.dataset.view = 'home';
    els.play.hidden = true;
    els.home.hidden = false;
    els.result.hidden = true;
    els.pause.hidden = true;
    hideToast();
    renderHome();
  }

  function ensureCanvasSize() {
    if (state.view !== 'play' || els.play.hidden) return false;
    const rect = els.canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.W = rect.width;
    view.H = rect.height;
    view.dpr = dpr;
    view.minDim = Math.min(rect.width, rect.height);
    /* 猫略缩、老鼠放大，避免大橘身体盖住目标 */
    view.catR = view.minDim * 0.125;
    view.mouseBaseR = view.catR * 0.52;
    renderer.resize(rect.width, rect.height, dpr);
    return true;
  }

  /* ------------------------------ level lifecycle ------------------------------ */
  function startLevel(index, options = {}) {
    const safeIndex = clamp(Number(index) || 0, 0, LEVELS.length - 1);
    if (safeIndex > records.unlocked - 1) return;
    clearScheduled();
    const level = LEVELS[safeIndex];
    state.levelIndex = safeIndex;
    state.level = level;
    state.phase = 'playing';
    state.paused = false;
    state.pauseReason = '';
    state.catches = 0;
    state.foodLost = 0;
    state.timeLeft = level.timeLimit;
    state.elapsed = 0;
    state.affinity = level.affinity;
    state.focus = 62;
    state.treats = level.treats;
    state.mice = [];
    state.nextMouseId = 1;
    state.queue = level.mice.map((entry, i) => ({ ...entry, idx: i, spawned: false })).sort((a, b) => a.at - b.at || a.idx - b.idx);
    state.projectiles = [];
    state.effects = [];
    state.logs = [];
    state.lastCheerAt = -99;
    state.cheerChain = 0;
    state.lastThrowAt = -99;
    state.targetedMouseId = 0;
    state.hoverProp = null;
    state.pointer = { x: 0.5, y: 0.7, inside: false };
    state.drag = { active: false, latched: false, moved: false, startPx: null, offset: { x: 0, y: 0 } };
    state.finishTimer = 0;
    state.finishOutcome = '';
    state.lastResult = null;
    state.shake = 0;
    state.holeAlert = 0;
    Object.keys(props).forEach((pid) => { props[pid].wobble = 0; });
    cat = {
      x: 0.42,
      y: 0.65,
      facing: 1,
      action: 'idle',
      actionTimer: 0,
      arriveAction: 'idle',
      arriveTimer: 0,
      commandLock: 0,
      carried: false,
      struggle: false,
      target: null,
      pounceTargetId: 0,
      pounceFrom: null,
      pounceTo: null,
      pounceT: 0,
      pounceDur: 0.32,
      pounceLocked: false,
      pose: null,
      blink: 0,
      blinkTimer: 1.4,
      playToyTimer: 0
    };

    els.result.hidden = true;
    els.pause.hidden = true;
    hideToast();
    els.levelName.textContent = `${level.chapterShort} · ${level.name}`;
    els.levelGoal.textContent = `抓住 ${level.target} 只老鼠 · 奶酪最多被偷 ${level.maxLoss} 口`;
    els.log.replaceChildren();
    addLog(`第 ${safeIndex + 1} 夜：${level.name}`);
    setMode('point');
    syncSoundButton();
    updateHud();
    showPlayView();
    if (!options.silent) {
      audio.unlock();
      audio.play('levelStart');
    }
    showToast(level.tip, 4200);
    addLog(level.intro);
    ensureCanvasSize();
    render();
    lastTs = performance.now();
    startLoop();
  }

  function finishLevel() {
    if (state.phase !== 'finishing') return;
    const level = state.level;
    const stars = computeStars({
      foodLost: state.foodLost,
      timeLeft: state.timeLeft,
      timeLimit: level.timeLimit,
      affinity: state.affinity
    });
    const prev = records.best[level.id] || { stars: 0, bestLeft: 0, plays: 0 };
    const nextBest = {
      stars: Math.max(prev.stars, stars),
      bestLeft: Number(Math.max(prev.bestLeft || 0, state.timeLeft).toFixed(1)),
      plays: (prev.plays || 0) + 1
    };
    records.best[level.id] = nextBest;
    records.unlocked = Math.max(records.unlocked, Math.min(LEVELS.length, state.levelIndex + 2));
    saveRecords();
    state.phase = 'won';
    state.lastResult = { outcome: 'won', stars };
    stopLoop();
    render();
    showResultOverlay('won', stars);
    audio.play('win');
  }

  function loseLevel(reason) {
    if (state.phase !== 'playing' && state.phase !== 'finishing') return;
    state.phase = 'lost';
    state.paused = false;
    state.lastResult = { outcome: 'lost', stars: 0, reason };
    stopLoop();
    render();
    showResultOverlay('lost', 0, reason);
    audio.play('lose');
  }

  function showResultOverlay(outcome, stars, reason = '') {
    const level = state.level;
    const won = outcome === 'won';
    els.resultKicker.textContent = won ? 'WATCH CLEARED // 守夜成功' : 'WATCH FAILED // 守夜失败';
    els.resultTitle.textContent = won ? (stars === 3 ? '漂亮的一夜！' : '守住了这一夜') : '这一夜没守住…';
    els.resultStars.innerHTML = [0, 1, 2].map((i) => `<span class="mod-catcmd-star${i < stars ? ' is-on' : ''}" aria-hidden="true">★</span>`).join('');
    els.resultStars.setAttribute('aria-label', `${stars} 星`);
    if (won) {
      els.resultCopy.textContent = stars === 3
        ? '奶酪一口没丢，大橘也完全信任你。'
        : stars === 2
          ? '任务完成！少丢一点奶酪、多留点时间，就能拿到三星。'
          : '总算守住了，不过大橘和奶酪都受了点委屈。';
    } else {
      const copyByReason = {
        time: '倒计时结束，小贼鼠还在厨房里。下次把响声和扑击衔接得更快一点。',
        food: '奶酪被偷走太多口了。先处理会叫的机灵鼠和会反击的大鼠，再堵住小贼鼠。',
        missed: '有老鼠溜回洞里，今晚抓不够目标了。试试指向鼠洞埋伏，或用响声把它们留在原地。'
      };
      els.resultCopy.textContent = copyByReason[reason] || copyByReason.missed;
    }
    els.resultCatches.textContent = `${state.catches} / ${level.target}`;
    els.resultFood.textContent = `${state.foodLost} 口`;
    els.resultTime.textContent = formatTime(state.timeLeft);
    els.resultAffinity.textContent = String(Math.round(state.affinity));
    const hasNext = state.levelIndex + 1 < LEVELS.length && records.unlocked > state.levelIndex + 1;
    els.resultNext.hidden = !won || !hasNext;
    els.resultNext.textContent = hasNext ? `下一关 · 第 ${state.levelIndex + 2} 夜` : '下一关';
    els.resultRetry.hidden = false;
    els.resultLevels.hidden = false;
    els.result.hidden = false;
  }

  function pauseGame(reason = 'manual') {
    if (state.phase !== 'playing' || state.paused) return false;
    state.paused = true;
    state.pauseReason = reason;
    stopLoop();
    if (state.drag.active || state.drag.latched) cancelCarry(true);
    els.pauseCopy.textContent = reason === 'hidden'
      ? '大橘在原地等你回来，倒计时已暂停。'
      : '当前守夜已暂停，倒计时和老鼠都停在原地。';
    els.pause.hidden = false;
    render();
    return true;
  }

  function resumeGame() {
    if (!state.paused) return;
    state.paused = false;
    state.pauseReason = '';
    els.pause.hidden = true;
    audio.unlock();
    audio.play('uiTap');
    lastTs = performance.now();
    startLoop();
    render();
  }

  /* ------------------------------ cat commands ------------------------------ */
  function pounceGuard() {
    if (cat && cat.action === 'pounce') {
      showToast('大橘正在扑击，等它落地！', 1100);
      return true;
    }
    return false;
  }

  function cancelCarry(silent = false) {
    if (!cat) return;
    const wasCarried = cat.carried;
    state.drag.active = false;
    state.drag.latched = false;
    state.drag.moved = false;
    cat.carried = false;
    cat.struggle = false;
    if (wasCarried && !silent) {
      cat.x = clamp(cat.x, 0.12, 0.89);
      cat.y = clamp(cat.y, 0.56, 0.87);
      cat.action = 'alert';
      cat.actionTimer = 0.7;
    }
  }

  function doScold() {
    if (state.phase !== 'playing' || state.paused || !cat || pounceGuard()) return;
    cancelVoiceTimers();
    audio.unlock();
    cancelCarry(true);
    audio.play('commandScold');
    const before = state.affinity;
    const drop = before < 45 ? 14 : 10;
    state.affinity = clamp(state.affinity - drop, 0, 100);
    state.focus = clamp(state.focus - 4, 0, 100);
    cat.target = null;
    state.targetedMouseId = 0;
    if (before >= 45) {
      cat.action = 'hiss';
      cat.actionTimer = 1.6;
      cat.commandLock = 1.35;
      scheduleVoice(() => audio.play('catHiss'), 150);
      showToast('大橘耳朵一压：哈——！它被凶得炸毛了…', 2500);
      addLog('你指责了大橘 · 大橘哈气，默契 -10');
    } else {
      cat.action = 'resist';
      cat.actionTimer = 2.2;
      cat.commandLock = 2.0;
      scheduleVoice(() => audio.play('catResist'), 150);
      showToast('大橘把脸扭到一边：不干了！先哄哄它吧', 2500);
      addLog('你指责了大橘 · 大橘开始反抗，默契 -14');
    }
    state.shake = Math.max(state.shake, 0.25);
    burst(cat.x, cat.y - 0.11, ['puff', 'spark'], 5, { colors: ['#ffe4bd', '#ffb7a2'] });
    applyNoise(cat.x, cat.y, 0.23, 18, { sound: false });
    updateHud();
    render();
  }

  function doCheer() {
    if (state.phase !== 'playing' || state.paused || !cat || pounceGuard()) return;
    cancelVoiceTimers();
    audio.unlock();
    audio.play('commandCheer');
    const sameBurst = state.elapsed - state.lastCheerAt < 1.5;
    state.cheerChain = sameBurst ? state.cheerChain + 1 : 0;
    state.lastCheerAt = state.elapsed;
    const gain = state.cheerChain === 0 ? 8 : state.cheerChain === 1 ? 4 : 2;
    state.affinity = clamp(state.affinity + gain, 0, 100);
    state.focus = clamp(state.focus + 6, 0, 100);
    let calmed = false;
    if (cat.commandLock > 0 || cat.action === 'hiss' || cat.action === 'resist' || cat.action === 'fear') {
      cat.commandLock = Math.max(0, cat.commandLock - 0.85);
      if (cat.commandLock <= 0.05) {
        cat.commandLock = 0;
        cat.action = 'alert';
        cat.actionTimer = 0.8;
        calmed = true;
      }
    }
    burst(cat.x, cat.y - 0.13, ['heart', 'heart', 'spark'], 4, { colors: ['#ff8e8e', '#ffb1a8', '#fff1c4'] });
    scheduleVoice(() => audio.play('catAlert'), 110);
    showToast(calmed ? `大橘被哄好了 · 默契 +${gain}` : `大橘翘起尾巴 · 默契 +${gain}`, 1800);
    addLog(`你鼓励了大橘 · 默契 +${gain}${sameBurst ? '（连续鼓励递减）' : ''}`);
    updateHud();
    render();
  }

  function doReward() {
    if (state.phase !== 'playing' || state.paused || !cat || pounceGuard()) return;
    audio.unlock();
    if (state.treats <= 0) {
      audio.play('uiTap');
      showToast('小鱼干已经吃完了，只剩摸摸和鼓励啦', 1700);
      return;
    }
    cancelVoiceTimers();
    cancelCarry(true);
    state.treats -= 1;
    state.affinity = clamp(state.affinity + 14, 0, 100);
    state.focus = clamp(state.focus + 22, 0, 100);
    cat.commandLock = 0;
    cat.target = null;
    cat.action = 'eat';
    cat.actionTimer = 1.5;
    state.targetedMouseId = 0;
    audio.play('commandReward');
    state.effects.push({
      kind: 'treat', x: clamp(cat.x + 0.05, 0.1, 0.9), y: cat.y - 0.07, vx: -0.015, vy: -0.18,
      life: 0.55, maxLife: 0.55, size: view.minDim * 0.022, rot: 0.2
    });
    burst(cat.x, cat.y - 0.04, ['spark', 'heart'], 4, { colors: ['#ffe27a', '#ffb19d'] });
    scheduleVoice(() => audio.play('catEat'), 380);
    showToast('奖励一条小鱼干 · 默契 +14，专注 +22', 2000);
    addLog('你奖励了大橘一条小鱼干');
    updateHud();
    render();
  }

  function directPet() {
    if (state.phase !== 'playing' || state.paused || !cat || pounceGuard()) return;
    cancelVoiceTimers();
    audio.unlock();
    if (cat.commandLock > 0 || cat.action === 'hiss' || cat.action === 'resist' || cat.action === 'fear') {
      audio.play('catResist');
      showToast('大橘还在闹别扭，先点「鼓励」或「奖励」哄哄它', 1900);
      addLog('你伸手摸了摸大橘 · 它缩了一下');
      return;
    }
    state.affinity = clamp(state.affinity + 3, 0, 100);
    state.focus = clamp(state.focus + 3, 0, 100);
    audio.play('catPurr');
    burst(cat.x, cat.y - 0.12, ['heart', 'spark'], 3, { colors: ['#ff9b9b', '#ffd2c2'] });
    showToast('摸摸大橘 · 它眯起眼睛呼噜了一声', 1600);
    addLog('你摸了摸大橘');
    updateHud();
    render();
  }

  function beginCarry(pointer) {
    if (!cat || cat.commandLock > 0 || cat.action === 'hiss' || cat.action === 'resist' || cat.action === 'fear' || cat.action === 'pounce') {
      audio.play('catResist');
      showToast('大橘现在不想被抱，先安抚一下它', 1600);
      return;
    }
    cancelVoiceTimers();
    audio.unlock();
    audio.play('pickUp');
    state.drag.active = true;
    state.drag.latched = false;
    state.drag.moved = false;
    state.drag.startPx = { x: pointer.x * view.W, y: pointer.y * view.H };
    state.drag.offset = { x: cat.x - pointer.x, y: cat.y - pointer.y };
    cat.carried = true;
    cat.struggle = state.affinity < 50;
    cat.action = 'carry';
    cat.actionTimer = 0;
    cat.target = null;
    state.targetedMouseId = 0;
    if (cat.struggle) {
      audio.play('catResist');
      showToast('大橘在你怀里扭来扭去…默契低于 50 时它会挣扎', 2000);
      addLog('你抱起了大橘 · 它有点挣扎');
    } else {
      scheduleVoice(() => audio.play('catAlert'), 100);
      showToast('大橘乖乖窝进怀里，拖到想放的位置松手', 1700);
      addLog('你抱起了大橘 · 它很配合');
    }
    updateHud();
    render();
  }

  function dropCarriedAt(point) {
    if (!cat || !cat.carried) return;
    cancelVoiceTimers();
    const wasStruggling = cat.struggle;
    cat.x = clamp(point.x, 0.12, 0.89);
    cat.y = clamp(point.y, 0.56, 0.87);
    cat.carried = false;
    cat.struggle = false;
    state.drag.active = false;
    state.drag.latched = false;
    state.drag.moved = false;
    audio.play('putDown');
    state.shake = Math.max(state.shake, 0.45);
    burst(cat.x, cat.y - 0.01, ['puff', 'spark'], 5, { colors: ['#ffefd4', '#ffd28a'] });
    applyNoise(cat.x, cat.y, 0.23, 22, { sound: false });
    if (wasStruggling) {
      state.affinity = clamp(state.affinity - 3, 0, 100);
      cat.action = 'resist';
      cat.actionTimer = 1.1;
      cat.commandLock = 0.9;
      scheduleVoice(() => audio.play('catResist'), 140);
      showToast('大橘落地就甩了甩毛：下次轻一点！', 1800);
      addLog('大橘落地 · 有点小情绪，默契 -3');
    } else {
      cat.action = 'alert';
      cat.actionTimer = 0.7;
      cat.commandLock = 0;
      state.focus = clamp(state.focus + 3, 0, 100);
      showToast('大橘稳稳落地，落地声惊动了附近的老鼠', 1600);
      addLog('大橘落地 · 附近老鼠更紧张了');
    }
    // A brave drop next to a frozen mouse turns into an immediate pounce.
    const frozen = activeMice()
      .filter((mouse) => mouse.state === 'freeze' && pxDistance(cat, mouse) <= pounceRange() * 0.95)
      .sort((a, b) => pxDistance(cat, a) - pxDistance(cat, b))[0];
    if (frozen && !wasStruggling) {
      schedule(() => {
        if (state.phase === 'playing' && cat && cat.action === 'alert' && getMouse(frozen.id)) startPounce(frozen.id);
      }, 170);
    }
    setMode('point', { silentHint: true });
    updateHud();
    render();
  }

  function pointAtMouse(mouse) {
    if (!cat || cat.commandLock > 0 || pounceGuard()) {
      if (cat && cat.commandLock > 0) {
        audio.play('catResist');
        showToast('大橘还在闹别扭，先鼓励或奖励它', 1500);
      }
      return;
    }
    cancelVoiceTimers();
    audio.unlock();
    audio.play('commandPoint');
    cancelCarry(true);
    cat.target = { kind: 'mouse', id: mouse.id };
    cat.action = 'stalk';
    cat.actionTimer = 0;
    state.targetedMouseId = mouse.id;
    const meta = MICE_TYPES[mouse.type];
    scheduleVoice(() => audio.play('catAlert'), 110);
    showToast(`大橘盯住了${meta.label} · 压低身体慢慢靠近`, 1800);
    addLog(`你指向${meta.label} · 大橘开始潜行`);
    updateHud();
    render();
  }

  function pointAtProp(propId) {
    if (!cat || cat.commandLock > 0 || pounceGuard()) {
      if (cat && cat.commandLock > 0) {
        audio.play('catResist');
        showToast('大橘还在闹别扭，先鼓励或奖励它', 1500);
      }
      return;
    }
    const prop = PROP_LAYOUT[propId];
    if (!prop) return;
    cancelVoiceTimers();
    audio.unlock();
    audio.play('commandPoint');
    cancelCarry(true);
    state.targetedMouseId = 0;
    let destX = prop.x;
    let destY = prop.y;
    let arriveAction = 'alert';
    let arriveTimer = 0.9;
    let label = prop.label;
    if (propId === 'hole') {
      destX = 0.205;
      destY = 0.785;
      arriveAction = 'ambush';
      arriveTimer = 4.0;
      label = '老鼠洞';
    } else if (propId === 'cheese') {
      destX = 0.645;
      destY = 0.615;
      arriveAction = 'sniff';
      arriveTimer = 1.5;
    } else if (propId === 'cup') {
      destX = 0.565;
      destY = 0.575;
      arriveAction = 'alert';
      arriveTimer = 0.95;
    } else if (propId === 'bowl') {
      destX = 0.52;
      destY = 0.83;
      arriveAction = 'sniff';
      arriveTimer = 1.5;
    } else if (propId === 'toy') {
      destX = 0.745;
      destY = 0.825;
      arriveAction = 'play';
      arriveTimer = 1.8;
    } else if (propId === 'box') {
      destX = 0.79;
      destY = 0.69;
      arriveAction = 'alert';
      arriveTimer = 0.95;
    }
    cat.target = { kind: 'prop', id: propId, x: clamp(destX, 0.12, 0.89), y: clamp(destY, 0.57, 0.87) };
    cat.action = 'move';
    cat.arriveAction = arriveAction;
    cat.arriveTimer = arriveTimer;
    cat.actionTimer = 0;
    scheduleVoice(() => audio.play('catAlert'), 110);
    const copy = propId === 'hole' ? '去鼠洞口埋伏' : arriveAction === 'play' ? '去玩铃铛球' : arriveAction === 'sniff' ? '去闻一闻' : '过去看看';
    showToast(`你指向${label} · 大橘${copy}`, 1700);
    addLog(`你指向${label} · 大橘${copy}`);
    updateHud();
    render();
  }

  function pointAtFloor(point) {
    if (!cat || cat.commandLock > 0 || pounceGuard()) {
      if (cat && cat.commandLock > 0) {
        audio.play('catResist');
        showToast('大橘还在闹别扭，先鼓励或奖励它', 1500);
      }
      return;
    }
    cancelVoiceTimers();
    audio.unlock();
    audio.play('commandPoint');
    cancelCarry(true);
    state.targetedMouseId = 0;
    cat.target = { kind: 'floor', x: clamp(point.x, 0.13, 0.89), y: clamp(point.y, 0.57, 0.87) };
    cat.action = 'move';
    cat.arriveAction = 'alert';
    cat.arriveTimer = 1.1;
    cat.actionTimer = 0;
    scheduleVoice(() => audio.play('catAlert'), 110);
    showToast('你指了指地板 · 大橘过去守着', 1400);
    addLog('你指向地板 · 大橘换了个位置');
    updateHud();
    render();
  }

  function patProp(propId) {
    if (state.phase !== 'playing' || state.paused) return;
    const prop = PROP_LAYOUT[propId];
    if (!prop || propId === 'hole') return;
    cancelVoiceTimers();
    audio.unlock();
    if (!props[propId]) props[propId] = { wobble: 0 };
    props[propId].wobble = 1;
    audio.play(prop.sound || 'patFloor');
    state.shake = Math.max(state.shake, 0.22 + prop.noise * 1.2);
    spawnRing(prop.x, prop.y, prop.noise);
    burst(prop.x, prop.y - 0.04, ['spark', 'puff'], 3, { colors: ['#fff3c9', '#ffe1b2'] });
    applyNoise(prop.x, prop.y, prop.noise, prop.tension, { sound: true });
    showToast(`你拍了拍${prop.label} · ${prop.descriptor}！附近老鼠更紧张了`, 1700);
    addLog(`你拍了拍${prop.label} · ${prop.descriptor}`);
    render();
  }

  function patFloorAt(point) {
    if (state.phase !== 'playing' || state.paused) return;
    cancelVoiceTimers();
    audio.unlock();
    const x = clamp(point.x, 0.1, 0.9);
    const y = clamp(point.y, 0.5, 0.9);
    audio.play('patFloor');
    state.shake = Math.max(state.shake, 0.25);
    spawnRing(x, y, 0.16);
    burst(x, y, ['puff', 'spark'], 3, { colors: ['#ffefd4', '#ffd490'] });
    applyNoise(x, y, 0.17, 24, { sound: true });
    showToast('啪！你拍了拍地板', 1300);
    addLog('你拍了拍地板');
    render();
  }

  function throwBallTo(point) {
    if (state.phase !== 'playing' || state.paused) return;
    cancelVoiceTimers();
    audio.unlock();
    if (state.elapsed - state.lastThrowAt < 0.72) {
      showToast('铃铛球还没落地，稍等一下', 1100);
      return;
    }
    const target = { x: clamp(point.x, 0.13, 0.9), y: clamp(point.y, 0.5, 0.88) };
    state.lastThrowAt = state.elapsed;
    state.projectiles.push({
      from: { x: 0.5, y: 0.97 }, to: target, t: 0, dur: 0.46, arc: 0.22,
      radius: 0.27, tension: 42
    });
    audio.play('throw');
    showToast('丢出铃铛球！', 1100);
    addLog('你丢出了铃铛球');
    render();
  }

  /* ------------------------------ noises / mouse reactions ------------------------------ */
  function spawnRing(x, y, sizeUnits) {
    state.effects.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: sizeUnits });
  }

  function burst(x, y, kinds, count, options = {}) {
    if (state.reduced) count = Math.min(count, 2);
    for (let i = 0; i < count; i += 1) {
      const kind = kinds[i % kinds.length];
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.04 + Math.random() * 0.1;
      const life = 0.55 + Math.random() * 0.45;
      state.effects.push({
        kind,
        x: x + (Math.random() - 0.5) * 0.02,
        y: y + (Math.random() - 0.5) * 0.02,
        vx: Math.cos(ang) * sp * 0.55,
        vy: Math.sin(ang) * sp - 0.07,
        life, maxLife: life,
        size: options.size || view.minDim * (0.012 + Math.random() * 0.012),
        color: options.colors ? options.colors[i % options.colors.length] : undefined,
        rot: Math.random() * Math.PI
      });
    }
  }

  function applyNoise(x, y, radiusUnits, tensionAdd, options = {}) {
    const radiusPx = radiusUnits * view.minDim;
    let hitAny = false;
    let frozeAny = false;
    activeMice().forEach((mouse) => {
      if (pxDistance(mouse, { x, y }) <= radiusPx) {
        hitAny = true;
        const before = mouse.state;
        addTension(mouse, tensionAdd, { source: 'noise' });
        if (mouse.state === 'freeze' && before !== 'freeze') frozeAny = true;
      }
    });
    spawnRing(x, y, radiusUnits);
    if (options.sound && hitAny && !frozeAny) audio.play('mouseTense');
    return hitAny;
  }

  function pushTensionPop(mouse, delta) {
    if (!mouse || !Number.isFinite(delta) || Math.abs(delta) < 8) return;
    state.effects.push({
      kind: 'text',
      x: clamp(mouse.x + (Math.random() - 0.5) * 0.03, 0.08, 0.92),
      y: mouse.y - 0.13,
      vx: 0,
      vy: -0.075,
      life: 0.85,
      maxLife: 0.85,
      size: Math.max(11, view.minDim * 0.03),
      text: `紧张 ${delta > 0 ? '+' : ''}${Math.round(delta)}`,
      color: delta > 0 ? '#ffe27a' : '#c8f1ff'
    });
  }

  function addTension(mouse, amount, options = {}) {
    if (!mouse || mouse.state === 'caught' || mouse.state === 'escaped') return;
    if (mouse.state === 'freeze') {
      mouse.tension = 100;
      return;
    }
    const mult = mouse.type === 'bruiser' ? 0.82 : 1;
    const delta = amount * mult;
    mouse.tension = clamp(mouse.tension + delta, 0, 100);
    if (options.announce !== false && (options.source === 'noise' || options.source === 'fallback')) pushTensionPop(mouse, delta);
    if (mouse.tension >= 100) {
      freezeMouse(mouse);
      return;
    }
    const source = options.source || 'cat';
    const canTense = mouse.state === 'walk' || mouse.state === 'forage' || mouse.state === 'startle';
    if (source === 'noise' && canTense && amount >= 8) {
      if (mouse.state !== 'tense') mouse.preTenseState = mouse.state;
      mouse.state = 'tense';
      mouse.timer = 1.6;
    } else if (mouse.tension >= 70 && canTense) {
      if (mouse.state !== 'tense') mouse.preTenseState = mouse.state;
      mouse.state = 'tense';
      mouse.timer = 1.6;
    }
  }

  function freezeMouse(mouse) {
    if (!mouse || mouse.state === 'freeze' || mouse.state === 'caught' || mouse.state === 'escaped') return;
    mouse.preFreezeState = mouse.state;
    mouse.afterFreeze = mouse.hasFood ? 'startle' : (mouse.state === 'flee' ? 'flee' : 'walk');
    mouse.state = 'freeze';
    mouse.timer = 1.6;
    mouse.tension = 100;
    audio.play('mouseFreeze');
    burst(mouse.x, mouse.y - 0.09, ['star', 'star', 'spark'], 5, { colors: ['#ffe27a', '#fff6d4'] });
    showToast(`${MICE_TYPES[mouse.type].label}被吓得呆住了！快让大橘扑上去！`, 1900);
    addLog(`${MICE_TYPES[mouse.type].label}呆住了 1.6 秒`);
    updateHud();
  }

  /* ------------------------------ spawning / escaping ------------------------------ */
  function spawnMouse(entry) {
    const cfg = MICE_TYPES[entry.type];
    const hole = PROP_LAYOUT.hole;
    const mouse = {
      id: state.nextMouseId,
      type: entry.type,
      seed: state.nextMouseId * 1.73 % 9,
      x: hole.x + 0.02,
      y: hole.y + 0.004,
      facing: 1,
      state: 'enter',
      timer: 0.65,
      tension: 6,
      bites: 0,
      biteTimer: 0,
      hasFood: false,
      fade: 1,
      timerFade: 0,
      target: null,
      callTimer: cfg.callEvery ? 2.0 + (mouseSeed(entry) * 0.5) : 0,
      preTenseState: 'walk',
      preFreezeState: 'walk',
      afterFreeze: 'walk',
      preCallState: 'walk',
      deltaX: 0,
      deltaY: 0,
      counterFrom: null,
      counterTo: null
    };
    state.nextMouseId += 1;
    state.mice.push(mouse);
    state.holeAlert = 1.4;
    audio.play('mouseSqueak');
    burst(hole.x + 0.02, hole.y - 0.02, ['puff', 'spark', 'puff'], 6, { colors: ['#ffefd4', '#ffd28a', '#fff6dd'] });
    spawnRing(hole.x + 0.02, hole.y - 0.01, 0.11);
    showToast(`${cfg.label}从鼠洞里钻出来了！`, 1500);
    addLog(`${cfg.label}从鼠洞里钻了出来`);
    return mouse;
  }

  function mouseSeed(entry) {
    return (Math.sin((entry.idx + 1) * 12.9898) * 43758.5453) % 1 * 0.5 + 0.5;
  }

  function escapeMouse(mouse) {
    if (!mouse || mouse.state === 'caught' || mouse.state === 'escaped') return;
    const cfg = MICE_TYPES[mouse.type];
    const hadFood = mouse.hasFood;
    mouse.state = 'escaped';
    mouse.timer = 0;
    mouse.timerFade = 0.6;
    mouse.fade = 1;
    mouse.hasFood = false;
    if (hadFood) {
      state.foodLost += 1;
      showToast(`${cfg.label}把奶酪偷回洞了！`, 2200);
      addLog(`${cfg.label}偷走了一口奶酪`);
      audio.play('catFail');
    } else {
      showToast(`${cfg.label}一溜烟钻回洞里了…`, 1800);
      addLog(`${cfg.label}逃回了鼠洞`);
    }
    updateHud();
    if (state.foodLost > state.level.maxLoss) {
      loseLevel('food');
      return;
    }
    checkProgress();
  }

  function checkProgress() {
    if (state.phase !== 'playing') return;
    if (state.catches >= state.level.target) {
      state.phase = 'finishing';
      state.finishOutcome = 'won';
      state.finishTimer = 1.0;
      state.targetedMouseId = 0;
      return;
    }
    if (state.catches + activeMice().length + unspawnedCount() < state.level.target) {
      loseLevel('missed');
    }
  }

  /* ------------------------------ cat update ------------------------------ */
  function updateCat(dt, passive = false) {
    if (!cat) return;
    if (cat.commandLock > 0) cat.commandLock = Math.max(0, cat.commandLock - dt);
    if (cat.blink > 0) {
      cat.blink -= dt;
    } else {
      cat.blinkTimer -= dt;
      if (cat.blinkTimer <= 0) {
        cat.blink = 0.11;
        cat.blinkTimer = 2.3 + Math.random() * 2.8;
      }
    }
    if (cat.carried) return;

    const timedActions = new Set(['hiss', 'resist', 'fear', 'success', 'fail', 'eat', 'play', 'sniff', 'alert']);
    if (timedActions.has(cat.action)) {
      cat.actionTimer -= dt;
      if (cat.action === 'play' && cat.target?.kind === 'prop' && cat.target.id === 'toy') {
        cat.playToyTimer -= dt;
        if (cat.playToyTimer <= 0) {
          cat.playToyTimer = 0.42;
          if (props.toy) props.toy.wobble = Math.max(props.toy.wobble, 0.85);
        }
      }
      if (cat.actionTimer <= 0) {
        cat.actionTimer = 0;
        cat.action = 'idle';
      }
      return;
    }

    if (cat.action === 'move') {
      if (!cat.target) {
        cat.action = 'idle';
        return;
      }
      const arrived = moveEntityToward(cat, cat.target.x, cat.target.y, catSpeed(), dt);
      if (arrived) catArrive();
      return;
    }

    if (cat.action === 'stalk') {
      const mouse = cat.target ? getMouse(cat.target.id) : null;
      if (!mouse) {
        cat.action = 'idle';
        cat.target = null;
        state.targetedMouseId = 0;
        return;
      }
      const dist = pxDistance(cat, mouse);
      const range = pounceRange();
      const stopDist = range * 0.66;
      /* face target and creep closer */
      const dx = (mouse.x - cat.x) * view.W;
      if (Math.abs(dx) > 2) cat.facing = dx >= 0 ? 1 : -1;
      if (dist > stopDist) {
        const speed = catSpeed() * (0.9 + Math.sin(state.visualTime * 9) * 0.04);
        moveEntityToward(cat, mouse.x, mouse.y, speed, dt);
      }
      /* stalking raises tension */
      if (dist <= range * 1.55) {
        addTension(mouse, (mouse.type === 'bruiser' ? 10 : 13) * dt * (state.focus >= 50 ? 1.12 : 0.94), { source: 'cat' });
      }
      if ((mouse.state === 'freeze' || (mouse.state === 'startle' && mouse.type !== 'bruiser')) && dist <= range * 1.15) {
        startPounce(mouse.id);
        return;
      }
      return;
    }

    if (cat.action === 'ambush') {
      cat.actionTimer -= dt;
      const target = activeMice()
        .filter((mouse) => {
          const dist = pxDistance(cat, mouse);
          if (dist > pounceRange() * 1.0) return false;
          if (mouse.state === 'freeze') return true;
          if (mouse.type === 'bruiser') return false;
          return (mouse.state === 'walk' || mouse.state === 'forage' || mouse.state === 'startle') && dist <= pounceRange() * 0.55;
        })
        .sort((a, b) => pxDistance(cat, a) - pxDistance(cat, b))[0];
      if (target) {
        startPounce(target.id);
        return;
      }
      if (cat.actionTimer <= 0) {
        cat.action = 'idle';
        showToast('大橘从洞口探出头：好像没动静…', 1300);
      }
      return;
    }

    if (cat.action === 'pounce') {
      cat.pounceT += dt / cat.pounceDur;
      const eased = 1 - Math.pow(1 - clamp(cat.pounceT, 0, 1), 2);
      cat.x = cat.pounceFrom.x + (cat.pounceTo.x - cat.pounceFrom.x) * eased;
      cat.y = cat.pounceFrom.y + (cat.pounceTo.y - cat.pounceFrom.y) * eased;
      if (cat.pounceT >= 1) resolvePounce();
      return;
    }
  }

  function catArrive() {
    const action = cat.arriveAction || 'alert';
    cat.action = action;
    cat.actionTimer = cat.arriveTimer || 0.9;
    cat.actionTimer = Math.max(0.2, cat.actionTimer);
    if (action === 'ambush') {
      audio.play('catAlert');
      showToast('大橘在鼠洞口埋伏好了 · 等老鼠出来就扑', 1800);
      addLog('大橘在鼠洞口埋伏');
    } else if (action === 'sniff') {
      audio.play('catSniff');
      state.focus = clamp(state.focus + 3, 0, 100);
      showToast('大橘凑近闻了闻…专注 +3', 1500);
      addLog('大橘闻了闻味道');
    } else if (action === 'play') {
      audio.play('catPlay');
      cat.playToyTimer = 0.1;
      if (props.toy) props.toy.wobble = 1;
      state.affinity = clamp(state.affinity + 5, 0, 100);
      state.focus = clamp(state.focus + 4, 0, 100);
      applyNoise(PROP_LAYOUT.toy.x, PROP_LAYOUT.toy.y, 0.15, 14, { sound: false });
      showToast('大橘扑着铃铛球玩起来了 · 默契 +5，专注 +4', 1800);
      addLog('大橘玩起了铃铛球');
    } else {
      audio.play('catAlert');
      showToast('大橘停下来四处张望', 1200);
    }
    updateHud();
  }

  function startPounce(mouseId) {
    const mouse = getMouse(mouseId);
    if (!cat || !mouse || cat.action === 'pounce') return;
    cat.action = 'pounce';
    cat.pounceTargetId = mouseId;
    cat.pounceFrom = { x: cat.x, y: cat.y };
    cat.pounceTo = { x: mouse.x, y: clamp(mouse.y, 0.54, 0.88) };
    cat.pounceT = 0;
    cat.pounceDur = 0.32;
    /* 起跳瞬间锁定：目标处于呆住（或普通老鼠正处于逃跑前摇）时，落地必中 */
    cat.pounceLocked = mouse.state === 'freeze' || (mouse.type !== 'bruiser' && mouse.state === 'startle');
    cat.actionTimer = 0;
    cat.target = null;
    cat.facing = mouse.x >= cat.x ? 1 : -1;
    audio.play('catStep');
    burst(cat.x, cat.y, ['puff', 'spark'], 3, { colors: ['#ffefd4', '#ffe0a8'] });
  }

  function resolvePounce() {
    const mouse = getMouse(cat.pounceTargetId);
    if (!cat) return;
    if (!mouse) {
      cat.action = 'idle';
      cat.pounceTargetId = 0;
      cat.pounceLocked = false;
      return;
    }
    const range = pounceRange();
    const dist = pxDistance(cat, mouse);
    const locked = Boolean(cat.pounceLocked);
    cat.pounceLocked = false;
    let success = false;
    if (mouse.state === 'caught' || mouse.state === 'escaped') success = false;
    else if (locked || mouse.state === 'freeze') success = true;
    else if (mouse.type === 'bruiser') success = false;
    else success = mouse.state === 'walk' || mouse.state === 'forage' || mouse.state === 'startle';
    state.targetedMouseId = 0;
    if (success) {
      mouse.state = 'caught';
      mouse.timer = 0;
      mouse.timerFade = 0.7;
      mouse.fade = 1;
      mouse.hasFood = false;
      state.catches += 1;
      state.affinity = clamp(state.affinity + 4, 0, 100);
      state.focus = clamp(state.focus + 5, 0, 100);
      cat.action = 'success';
      cat.actionTimer = 1.2;
      state.shake = Math.max(state.shake, 0.35);
      audio.play('mouseCatch');
      scheduleVoice(() => audio.play('catSuccess'), 110);
      burst(mouse.x, mouse.y - 0.1, ['heart', 'star', 'spark'], 7, { colors: ['#ff9f9f', '#ffe27a', '#fff3c9'] });
      showToast(`抓到啦！大橘扑中了${MICE_TYPES[mouse.type].label}`, 1900);
      addLog(`大橘扑中了${MICE_TYPES[mouse.type].label} · 默契 +4，专注 +5`);
      updateHud();
      checkProgress();
      return;
    }
    // Miss / counter-attack
    state.focus = clamp(state.focus - 8, 0, 100);
    cat.action = 'fail';
    cat.actionTimer = 1.1;
    if (mouse.type === 'bruiser') {
      mouse.state = 'counter';
      mouse.timer = 0.75;
      mouse.counterFrom = { x: mouse.x, y: mouse.y };
      mouse.counterTo = { x: cat.x, y: cat.y };
      mouse.facing = cat.x >= mouse.x ? 1 : -1;
      state.affinity = clamp(state.affinity - 4, 0, 100);
      cat.action = 'fear';
      cat.actionTimer = 1.2;
      cat.commandLock = 0.55;
      audio.play('mouseCounter');
      scheduleVoice(() => audio.play('catFear'), 130);
      showToast('大鼠没被吓呆，反手把大橘吓了一跳！默契 -4', 2200);
      addLog('大鼠反击 · 大橘害怕了，默契 -4');
      burst(mouse.x, mouse.y - 0.05, ['puff', 'spark'], 4, { colors: ['#ffe0d4', '#ffbea8'] });
    } else {
      mouse.state = 'flee';
      mouse.target = { x: PROP_LAYOUT.hole.x, y: PROP_LAYOUT.hole.y };
      mouse.facing = mouse.x >= PROP_LAYOUT.hole.x ? -1 : 1;
      audio.play('mouseFlee');
      audio.play('catFail');
      showToast('扑空了！老鼠吓得窜回洞里', 1800);
      addLog('大橘扑空了 · 老鼠逃窜');
      burst(mouse.x, mouse.y, ['puff', 'spark'], 3, { colors: ['#ffe6cc', '#ffd38f'] });
    }
    updateHud();
    checkProgress();
  }

  /* ------------------------------ mouse update ------------------------------ */
  function updateMice(dt, passive = false) {
    /* spawn due mice (cap 3 active) */
    if (!passive) {
      while (state.queue.length > 0) {
        let next = null;
        for (let i = 0; i < state.queue.length; i += 1) {
          if (!state.queue[i].spawned) { next = state.queue[i]; break; }
        }
        if (!next || state.elapsed < next.at) break;
        if (activeMice().length >= 3) break;
        next.spawned = true;
        spawnMouse(next);
      }
    }

    const hole = PROP_LAYOUT.hole;
    state.mice.forEach((mouse) => {
      if (mouse.state === 'caught' || mouse.state === 'escaped') {
        mouse.timerFade -= dt;
        mouse.fade = clamp(mouse.timerFade / 0.6, 0, 1);
        return;
      }
      const cfg = MICE_TYPES[mouse.type];
      switch (mouse.state) {
        case 'enter': {
          mouse.facing = 1;
          mouse.timer -= dt;
          moveEntityToward(mouse, 0.158, 0.808, mouseSpeed(mouse, 'walk') * 1.0, dt);
          if (mouse.timer <= 0) {
            mouse.state = 'walk';
            mouse.target = { ...cfg.foodSpot };
          }
          break;
        }
        case 'walk': {
          /* squeaker calls periodically */
          if (!passive && cfg.callEvery) {
            mouse.callTimer -= dt;
            if (mouse.callTimer <= 0) {
              mouse.callTimer = cfg.callEvery;
              mouse.preCallState = 'walk';
              mouse.state = 'call';
              mouse.timer = 0.8;
              triggerMouseCall(mouse);
              break;
            }
          }
          mouse.tension = Math.max(0, mouse.tension - cfg.decay * dt);
          const spot = mouse.target || cfg.foodSpot;
          const arrived = moveEntityToward(mouse, spot.x, spot.y, mouseSpeed(mouse, 'walk'), dt);
          if (arrived) {
            mouse.state = 'forage';
            mouse.biteTimer = 0;
            mouse.facing = spot.x >= 0.6 ? -1 : 1;
          }
          break;
        }
        case 'forage': {
          mouse.facing = cfg.foodSpot.x >= 0.6 ? -1 : 1;
          mouse.tension = Math.max(0, mouse.tension - cfg.decay * dt);
          if (!passive && cfg.callEvery) {
            mouse.callTimer -= dt;
            if (mouse.callTimer <= 0) {
              mouse.callTimer = cfg.callEvery;
              mouse.preCallState = 'forage';
              mouse.state = 'call';
              mouse.timer = 0.8;
              triggerMouseCall(mouse);
              break;
            }
          }
          mouse.biteTimer += dt;
          if (mouse.biteTimer >= cfg.biteEvery) {
            mouse.biteTimer -= cfg.biteEvery;
            mouse.bites += 1;
            spawnCrumb(mouse);
            if (mouse.bites >= cfg.bites && !passive) {
              mouse.hasFood = true;
              /* 逃跑前摇：先愣住抖 0.42 秒并提醒玩家，再窜回洞里 */
              mouse.state = 'startle';
              mouse.timer = 0.42;
              mouse.target = { x: hole.x, y: hole.y };
              mouse.facing = hole.x >= mouse.x ? 1 : -1;
              audio.play('mouseTense');
              showToast(`${cfg.label}叼起一口奶酪，要跑了！`, 1800);
              addLog(`${cfg.label}叼起奶酪，愣住了`);
            } else {
              audio.play('mouseNibble');
            }
          }
          break;
        }
        case 'startle': {
          mouse.timer -= dt;
          mouse.facing = hole.x >= mouse.x ? 1 : -1;
          mouse.tension = Math.max(0, mouse.tension - cfg.decay * 0.4 * dt);
          if (mouse.timer <= 0) {
            mouse.state = 'flee';
            mouse.target = { x: hole.x, y: hole.y };
            audio.play('mouseFlee');
          }
          break;
        }
        case 'tense': {
          mouse.timer -= dt;
          mouse.tension = Math.max(0, mouse.tension - cfg.decay * 0.55 * dt);
          if (mouse.timer <= 0) {
            if (mouse.hasFood || mouse.preTenseState === 'startle') {
              mouse.state = 'startle';
              mouse.timer = 0.35;
              mouse.target = { x: hole.x, y: hole.y };
              mouse.facing = hole.x >= mouse.x ? 1 : -1;
            } else {
              mouse.state = mouse.preTenseState === 'forage' ? 'forage' : 'walk';
              if (mouse.state === 'walk') mouse.target = { ...cfg.foodSpot };
              else mouse.facing = cfg.foodSpot.x >= 0.6 ? -1 : 1;
            }
          }
          break;
        }
        case 'freeze': {
          mouse.timer -= dt;
          if (mouse.timer <= 0) {
            mouse.tension = 28;
            const nextState = mouse.afterFreeze || (mouse.hasFood ? 'startle' : 'walk');
            mouse.state = nextState;
            if (nextState === 'flee') {
              mouse.target = { x: hole.x, y: hole.y };
            } else if (nextState === 'startle') {
              mouse.timer = 0.35;
              mouse.target = { x: hole.x, y: hole.y };
              mouse.facing = hole.x >= mouse.x ? 1 : -1;
            } else {
              mouse.state = 'walk';
              mouse.target = { ...cfg.foodSpot };
            }
          }
          break;
        }
        case 'call': {
          mouse.timer -= dt;
          if (mouse.timer <= 0) {
            if (mouse.hasFood) {
              mouse.state = 'startle';
              mouse.timer = 0.35;
              mouse.target = { x: hole.x, y: hole.y };
              mouse.facing = hole.x >= mouse.x ? 1 : -1;
            } else {
              mouse.state = mouse.preCallState === 'forage' ? 'forage' : 'walk';
              if (mouse.state === 'walk') mouse.target = { ...cfg.foodSpot };
            }
          }
          break;
        }
        case 'flee': {
          const arrived = moveEntityToward(mouse, hole.x, hole.y, mouseSpeed(mouse, 'flee'), dt);
          if (arrived || pxDistance(mouse, hole) < view.minDim * 0.062) {
            escapeMouse(mouse);
          }
          break;
        }
        case 'counter': {
          mouse.timer -= dt;
          const progress = 1 - mouse.timer / 0.75;
          const lunge = Math.sin(clamp(progress, 0, 1) * Math.PI) * 0.55;
          if (mouse.counterFrom && mouse.counterTo) {
            mouse.x = mouse.counterFrom.x + (mouse.counterTo.x - mouse.counterFrom.x) * lunge;
            mouse.y = mouse.counterFrom.y + (mouse.counterTo.y - mouse.counterFrom.y) * lunge;
          }
          if (mouse.timer <= 0) {
            if (mouse.counterFrom) {
              mouse.x = mouse.counterFrom.x;
              mouse.y = mouse.counterFrom.y;
            }
            if (mouse.hasFood) {
              mouse.state = 'flee';
              mouse.target = { x: hole.x, y: hole.y };
            } else {
              mouse.tension = 40;
              mouse.state = 'walk';
              mouse.target = { ...cfg.foodSpot };
            }
          }
          break;
        }
        default:
          break;
      }
    });

    /* prune long-gone mice after fade */
    state.mice = state.mice.filter((mouse) => {
      if (mouse.state === 'caught' || mouse.state === 'escaped') return mouse.fade > 0;
      return true;
    });
  }

  function triggerMouseCall(mouse) {
    audio.play('mouseCall');
    showToast(`${MICE_TYPES[mouse.type].label}吱吱大叫：同伴都听见了！`, 1700);
    addLog(`${MICE_TYPES[mouse.type].label}吱吱叫了起来`);
    spawnRing(mouse.x, mouse.y - 0.04, 0.11);
    activeMice().forEach((other) => {
      if (other.id === mouse.id) return;
      if (pxDistance(other, mouse) <= view.minDim * 0.36) {
        addTension(other, 12, { source: 'call' });
      }
    });
  }

  function spawnCrumb(mouse) {
    if (state.reduced) return;
    burst(mouse.x + (mouse.facing >= 0 ? 0.03 : -0.03), mouse.y - 0.03, ['crumb'], 2, { colors: ['#ffd15c', '#f5b53f'] });
  }

  function updateProjectiles(dt) {
    for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
      const pj = state.projectiles[i];
      pj.t += dt / pj.dur;
      if (pj.t >= 1) {
        state.projectiles.splice(i, 1);
        audio.play('throwLand');
        state.shake = Math.max(state.shake, 0.5);
        spawnRing(pj.to.x, pj.to.y, pj.radius);
        burst(pj.to.x, pj.to.y - 0.02, ['spark', 'puff', 'star'], 5, { colors: ['#fff1c4', '#ffd15c'] });
        applyNoise(pj.to.x, pj.to.y, pj.radius, pj.tension, { sound: true });
        addLog('铃铛球落地 · 叮铃铃！');
      }
    }
  }

  function updateEffects(dt) {
    Object.keys(props).forEach((pid) => {
      if (props[pid].wobble > 0) props[pid].wobble = Math.max(0, props[pid].wobble - dt * 3.1);
    });
    for (let i = state.effects.length - 1; i >= 0; i -= 1) {
      const fx = state.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        state.effects.splice(i, 1);
        continue;
      }
      fx.x += (fx.vx || 0) * dt;
      fx.y += (fx.vy || 0) * dt;
      if (fx.kind === 'treat') {
        fx.vy += 0.55 * dt;
        fx.rot += 3.2 * dt;
      } else if (fx.kind === 'heart' || fx.kind === 'star' || fx.kind === 'crumb') {
        fx.vy += 0.05 * dt;
      }
    }
  }

  /* ------------------------------ loop / update / render ------------------------------ */
  function update(dt) {
    state.visualTime += dt;
    state.shake = Math.max(0, state.shake - dt * 2.8);
    state.holeAlert = Math.max(0, state.holeAlert - dt);
    if (state.phase === 'finishing') {
      state.finishTimer -= dt;
      updateCat(dt, true);
      updateMice(dt, true);
      updateProjectiles(dt);
      updateEffects(dt);
      if (state.finishTimer <= 0) finishLevel();
      return;
    }
    if (state.phase !== 'playing' || state.paused) {
      updateEffects(dt);
      return;
    }
    state.elapsed += dt;
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    state.focus = Math.max(0, state.focus - dt * 0.42);
    if (state.timeLeft <= 0) {
      loseLevel('time');
      return;
    }
    updateCat(dt, false);
    updateMice(dt, false);
    updateProjectiles(dt);
    updateEffects(dt);
    updateHud();
    if (state.phase === 'playing') checkProgress();
  }

  function render() {
    if (!cat || state.view !== 'play') return;
    if (view.W < 10 || view.H < 10) return;
    const dt = state.lastDt || 0.016;
    renderer.draw({
      W: view.W,
      H: view.H,
      minDim: view.minDim,
      catR: view.catR,
      mouseBaseR: view.mouseBaseR,
      time: performance.now() / 1000,
      dt,
      reduced: state.reduced,
      cat,
      mice: state.mice,
      props,
      projectiles: state.projectiles,
      effects: state.effects,
      mode: state.mode,
      hoverProp: state.hoverProp,
      pointer: state.pointer,
      targetedMouseId: state.targetedMouseId,
      holeAlert: state.holeAlert,
      shake: state.shake
    });
    els.catState.textContent = catStatusText();
  }

  function frame(ts) {
    if (!loopRunning || disposed) return;
    const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
    lastTs = ts;
    state.lastDt = dt;
    update(dt);
    render();
    if (loopRunning && (state.phase === 'playing' || state.phase === 'finishing') && !state.paused && !document.hidden && state.view === 'play') {
      rafId = window.requestAnimationFrame(frame);
    } else {
      loopRunning = false;
      rafId = 0;
    }
  }

  function startLoop() {
    if (loopRunning || disposed || state.paused || state.view !== 'play' || document.hidden) return;
    if (state.phase !== 'playing' && state.phase !== 'finishing') return;
    loopRunning = true;
    lastTs = performance.now();
    rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    loopRunning = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /* ------------------------------ pointer input ------------------------------ */
  function eventPoint(event) {
    const rect = els.canvas.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;
    return {
      x: clamp((event.clientX - rect.left) / w, 0, 1),
      y: clamp((event.clientY - rect.top) / h, 0, 1),
      px: event.clientX - rect.left,
      py: event.clientY - rect.top
    };
  }

  function hitCat(point) {
    if (!cat) return false;
    return pxDistance(cat, point) <= Math.max(view.minDim * 0.115, view.catR * 1.55);
  }

  function hitMouse(point) {
    const radius = Math.max(30, view.mouseBaseR * 2.65);
    let best = null;
    let bestDist = Infinity;
    activeMice().forEach((mouse) => {
      const d = pxDistance(mouse, point);
      const scale = mouse.type === 'bruiser' ? 1.18 : 1;
      if (d <= radius * scale && d < bestDist) {
        best = mouse;
        bestDist = d;
      }
    });
    return best;
  }

  function hitProp(point) {
    let best = null;
    let bestScore = Infinity;
    Object.keys(PROP_LAYOUT).forEach((pid) => {
      const prop = PROP_LAYOUT[pid];
      const radius = pid === 'hole'
        ? Math.max(40, view.minDim * 0.14)
        : Math.max(30, Math.min(52, prop.r * view.minDim * 1.15));
      const d = pxDistance(prop, point);
      if (d <= radius && d / radius < bestScore) {
        best = pid;
        bestScore = d / radius;
      }
    });
    return best;
  }

  function onCanvasDown(event) {
    if (state.view !== 'play' || state.phase !== 'playing' || state.paused) return;
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    audio.unlock();
    const point = eventPoint(event);
    state.pointer = { x: point.x, y: point.y, inside: true };

    if (state.drag.latched && cat && cat.carried) {
      dropCarriedAt(point);
      return;
    }
    if (state.mode === 'carry') {
      if (hitCat(point)) {
        beginCarry(point);
        try { els.canvas.setPointerCapture(event.pointerId); } catch (error) { /* synthetic events */ }
      } else {
        showToast('先按住大橘，再拖到想放的位置', 1500);
      }
      return;
    }
    if (state.mode === 'throw') {
      throwBallTo(point);
      return;
    }
    if (state.mode === 'pat') {
      const mouse = hitMouse(point);
      if (mouse) {
        patFloorAt({ x: mouse.x, y: mouse.y + 0.02 });
        return;
      }
      const propId = hitProp(point);
      if (propId && propId !== 'hole') patProp(propId);
      else patFloorAt(point);
      return;
    }
    /* default: point mode */
    if (hitCat(point)) {
      directPet();
      return;
    }
    const mouse = hitMouse(point);
    if (mouse) {
      pointAtMouse(mouse);
      return;
    }
    const propId = hitProp(point);
    if (propId) {
      pointAtProp(propId);
      return;
    }
    pointAtFloor(point);
  }

  function onWindowMove(event) {
    if (state.view !== 'play' || state.phase !== 'playing') return;
    const point = eventPoint(event);
    state.pointer = { x: point.x, y: point.y, inside: true };
    if (state.drag.active && cat && cat.carried) {
      const start = state.drag.startPx;
      if (start && Math.hypot(point.px - start.x, point.py - start.y) > 8) state.drag.moved = true;
      cat.x = clamp(point.x + state.drag.offset.x, 0.12, 0.89);
      cat.y = clamp(point.y + state.drag.offset.y, 0.5, 0.88);
      render();
      return;
    }
    if (state.mode === 'pat' || state.mode === 'point') {
      const propId = hitProp(point);
      /* 鼠洞也参与悬停高亮，指向模式下会显示「鼠洞 · 点这里埋伏」 */
      state.hoverProp = propId || null;
    } else {
      state.hoverProp = null;
    }
  }

  function onWindowUp(event) {
    if (state.view !== 'play' || state.phase !== 'playing') return;
    if (!state.drag.active || !cat || !cat.carried) return;
    const point = eventPoint(event);
    state.drag.active = false;
    if (state.drag.moved) {
      dropCarriedAt(point);
    } else {
      state.drag.latched = true;
      showToast('大橘已经在怀里啦 · 再点一下地面把它放下来', 1700);
      render();
    }
  }

  function onCanvasLeave() {
    if (state.drag.active) return;
    state.pointer.inside = false;
    state.hoverProp = null;
  }

  /* ------------------------------ DOM events ------------------------------ */
  els.start.addEventListener('click', () => {
    audio.unlock();
    audio.play('uiTap');
    startLevel(Number(els.start.dataset.startIndex) || 0);
  }, { signal });

  els.levels.addEventListener('click', (event) => {
    const button = event.target.closest('.mod-catcmd-level');
    if (!button || button.disabled) return;
    audio.unlock();
    audio.play('uiTap');
    startLevel(Number(button.dataset.index) || 0);
  }, { signal });

  els.back.addEventListener('click', () => {
    if (state.phase === 'playing' && !state.paused) {
      audio.play('uiTap');
      pauseGame('manual');
    } else if (state.phase === 'playing' && state.paused) {
      resumeGame();
    } else {
      audio.play('uiTap');
      showHomeView();
    }
  }, { signal });

  els.sound.addEventListener('click', () => {
    records.sound = records.sound === false;
    saveRecords();
    syncSoundButton();
    if (records.sound !== false) {
      audio.unlock();
      audio.play('uiTap');
    }
  }, { signal });

  $$('[data-command]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.phase !== 'playing' || state.paused) return;
      cancelVoiceTimers();
      const command = button.dataset.command;
      switch (command) {
        case 'scold': doScold(); break;
        case 'cheer': doCheer(); break;
        case 'reward': doReward(); break;
        case 'carry':
          audio.unlock();
          audio.play('uiTap');
          if (state.mode === 'carry' && (state.drag.active || state.drag.latched)) cancelCarry();
          setMode('carry');
          showToast('按住大橘拖到目的地松手；也可先点大橘再点地面', 1800);
          break;
        case 'point':
          audio.play('uiTap');
          setMode('point');
          showToast(els.modeHint.textContent, 1700);
          break;
        case 'throw':
          audio.play('uiTap');
          setMode('throw');
          showToast(els.modeHint.textContent, 1700);
          break;
        case 'pat':
          audio.play('uiTap');
          setMode('pat');
          showToast(els.modeHint.textContent, 1700);
          break;
        default: break;
      }
      updateHud();
      render();
    });
  });

  els.resultNext.addEventListener('click', () => {
    if (state.levelIndex + 1 < LEVELS.length && records.unlocked > state.levelIndex + 1) {
      audio.play('uiTap');
      startLevel(state.levelIndex + 1);
    }
  }, { signal });
  els.resultRetry.addEventListener('click', () => {
    audio.play('uiTap');
    startLevel(state.levelIndex);
  }, { signal });
  els.resultLevels.addEventListener('click', () => {
    audio.play('uiTap');
    showHomeView();
  }, { signal });
  els.pauseResume.addEventListener('click', () => resumeGame(), { signal });
  els.pauseQuit.addEventListener('click', () => {
    audio.play('uiTap');
    showHomeView();
  }, { signal });

  els.canvas.addEventListener('pointerdown', onCanvasDown, { signal });
  els.canvas.addEventListener('pointerleave', onCanvasLeave, { signal });
  window.addEventListener('pointermove', onWindowMove, { signal });
  window.addEventListener('pointerup', onWindowUp, { signal });
  window.addEventListener('pointercancel', onWindowUp, { signal });

  function onKeydown(event) {
    if (state.view !== 'play' || state.phase !== 'playing' || state.paused) return;
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === '1') { event.preventDefault(); doScold(); }
    else if (key === '2') { event.preventDefault(); doCheer(); }
    else if (key === '3') { event.preventDefault(); doReward(); }
    else if (key === '4') { event.preventDefault(); root.querySelector('[data-command="carry"]')?.click(); }
    else if (key === '5') { event.preventDefault(); root.querySelector('[data-command="point"]')?.click(); }
    else if (key === '6') { event.preventDefault(); root.querySelector('[data-command="throw"]')?.click(); }
    else if (key === '7') { event.preventDefault(); root.querySelector('[data-command="pat"]')?.click(); }
    else if (key === 'escape' || key === 'p') {
      event.preventDefault();
      if (els.pause.hidden) pauseGame('manual'); else resumeGame();
    }
  }
  document.addEventListener('keydown', onKeydown, { signal });

  function onVisibilityChange() {
    if (document.hidden && state.view === 'play' && state.phase === 'playing' && !state.paused) {
      pauseGame('hidden');
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange, { signal });

  if (reducedMedia) {
    const onReducedChange = (event) => {
      state.reduced = Boolean(event.matches);
      if (state.view === 'play') render();
    };
    if (typeof reducedMedia.addEventListener === 'function') reducedMedia.addEventListener('change', onReducedChange, { signal });
  }

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      if (state.view !== 'play' || els.play.hidden) return;
      if (ensureCanvasSize()) render();
    });
    resizeObserver.observe(els.stage);
  }
  const onResize = () => {
    if (state.view !== 'play' || els.play.hidden) return;
    if (ensureCanvasSize()) render();
  };
  window.addEventListener('resize', onResize, { signal });

  renderHome();
  syncSoundButton();
  setMode('point', { silentHint: true });
  ensureCanvasSize();
  render();

  /* ------------------------------ test / QA hooks ------------------------------ */
  const shell = root.querySelector('.mod-catcmd-root');
  const hook = {
    snapshot() {
      let canvasRect = { left: 0, top: 0, width: 0, height: 0 };
      try {
        const r = els.canvas.getBoundingClientRect();
        canvasRect = { left: +r.left.toFixed(1), top: +r.top.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
      } catch (error) { /* ignore */ }
      return {
        view: state.view,
        phase: state.phase,
        paused: state.paused,
        pauseReason: state.pauseReason,
        mode: state.mode,
        hoverProp: state.hoverProp || null,
        levelId: state.level?.id || '',
        levelIndex: state.levelIndex,
        levelName: state.level?.name || '',
        catches: state.catches,
        goal: state.level?.target || 0,
        foodLost: state.foodLost,
        maxLoss: state.level?.maxLoss || 0,
        timeLeft: +state.timeLeft.toFixed(2),
        elapsed: +state.elapsed.toFixed(2),
        affinity: Math.round(state.affinity),
        focus: Math.round(state.focus),
        treats: state.treats,
        soundOn: records.sound !== false,
        lastSound: audio.lastCue,
        reducedMotion: state.reduced,
        records: JSON.parse(JSON.stringify(records)),
        cat: cat ? {
          x: +cat.x.toFixed(4), y: +cat.y.toFixed(4), action: cat.action, facing: cat.facing,
          commandLock: +cat.commandLock.toFixed(2), carried: cat.carried, struggle: cat.struggle,
          pounceLocked: Boolean(cat.pounceLocked),
          bubblePoint: cat.bubblePoint ? { x: +cat.bubblePoint.x.toFixed(1), y: +cat.bubblePoint.y.toFixed(1) } : null
        } : null,
        holeAlert: +state.holeAlert.toFixed(2),
        mice: state.mice.filter((mouse) => mouse.state !== 'caught' && mouse.state !== 'escaped').map((mouse) => ({
          id: mouse.id, type: mouse.type, state: mouse.state, x: +mouse.x.toFixed(4), y: +mouse.y.toFixed(4),
          tension: Math.round(mouse.tension), bites: mouse.bites, hasFood: mouse.hasFood,
          timer: +Number(mouse.timer || 0).toFixed(2)
        })),
        props: Object.fromEntries(Object.keys(PROP_LAYOUT).map((pid) => [pid, { x: PROP_LAYOUT[pid].x, y: PROP_LAYOUT[pid].y }])),
        canvas: canvasRect,
        stageSize: { w: +view.W.toFixed(1), h: +view.H.toFixed(1), min: +view.minDim.toFixed(1), catR: +view.catR.toFixed(1), pounceRange: +pounceRange().toFixed(1) },
        unlocked: records.unlocked,
        best: JSON.parse(JSON.stringify(records.best)),
        resultOpen: !els.result.hidden,
        pauseOpen: !els.pause.hidden,
        resultOutcome: state.lastResult?.outcome || '',
        resultStars: state.lastResult?.stars || 0,
        logs: state.logs.slice()
      };
    },
    lastSound() { return audio.lastCue; }
  };
  root.__catCommand = hook;
  if (shell) shell.__catCommand = hook;

  /* ------------------------------ cleanup ------------------------------ */
  function isInProgress() {
    return state.view === 'play' && state.phase === 'playing' && !state.paused;
  }

  function suspend() {
    if (!isInProgress()) return false;
    return pauseGame('switch');
  }

  function resume() {
    if (state.paused && state.pauseReason === 'switch') resumeGame();
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    loopRunning = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    if (toastTimer) window.clearTimeout(toastTimer);
    clearScheduled();
    controller.abort();
    if (resizeObserver) {
      try { resizeObserver.disconnect(); } catch (error) { /* ignore */ }
    }
    audio.close();
    delete root.__catCommand;
    if (shell) delete shell.__catCommand;
    root.replaceChildren();
  }

  cleanup.isInProgress = isInProgress;
  cleanup.suspend = suspend;
  cleanup.resume = resume;
  cleanup.getState = () => ({
    view: state.view,
    phase: state.phase,
    levelId: state.level?.id || '',
    catches: state.catches,
    foodLost: state.foodLost
  });
  return cleanup;
}

export default { id, title, status, mount };
