/* ==========================================================================
   REFLEX_LAB.EXE — 神经反应实验室
   Two parallel experiments in one game shell:
     1. 反应测试  — 5-round visual GO reaction time
     2. 舒尔特方格 — classic 1→25 and mutation random-target 5×5 grid
   Pure local records, restrained neon-motion, mobile one-screen layout.
   ========================================================================== */

import { initModeIndicator } from '../../shared/mode-indicator.js';
import { prefersReducedMotion } from '../../shared/dom.js';
import { readJSON, writeJSON } from '../../shared/storage.js';

export const id = 'reflex-lab';
export const title = '神经反应实验室';
export const status = 'available';

export const RECORDS_KEY = 'mod-reflex-lab-records-v1';
export const REACTION_ROUNDS = 5;
export const REACTION_WAIT_MIN = 800;
export const REACTION_WAIT_MAX = 2500;
export const REACTION_FEEDBACK_MS = 650;
export const REACTION_FALSE_START_MS = 850;
export const SCHULTE_ERROR_PENALTY_MS = 1000;

export const REACTION_RATINGS = [
  { max: 220, label: '超频反射' },
  { max: 260, label: '闪电神经' },
  { max: 310, label: '稳定输出' },
  { max: 380, label: '正常发挥' },
  { max: Infinity, label: '需要充电' }
];

export const SCHULTE_RATINGS = [
  { max: 20000, label: '视觉雷达' },
  { max: 28000, label: '专注在线' },
  { max: 38000, label: '稳步完成' },
  { max: Infinity, label: '继续训练' }
];

export function ratingForReaction(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return REACTION_RATINGS[REACTION_RATINGS.length - 1].label;
  return (REACTION_RATINGS.find((item) => value <= item.max) || REACTION_RATINGS[REACTION_RATINGS.length - 1]).label;
}

export function ratingForSchulte(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return SCHULTE_RATINGS[SCHULTE_RATINGS.length - 1].label;
  return (SCHULTE_RATINGS.find((item) => value <= item.max) || SCHULTE_RATINGS[SCHULTE_RATINGS.length - 1]).label;
}

export function effectiveSchulteMs(timeMs, errors = 0) {
  const time = Number.isFinite(Number(timeMs)) ? Math.max(0, Number(timeMs)) : 0;
  const count = Number.isFinite(Number(errors)) ? Math.max(0, Math.floor(Number(errors))) : 0;
  return time + count * SCHULTE_ERROR_PENALTY_MS;
}

export function formatMs(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return '—';
  return `${Math.round(value)} ms`;
}

export function formatSeconds(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value < 0) return '0.00 s';
  return `${(value / 1000).toFixed(2)} s`;
}

export function createShuffledGrid(size = 25, rng = Math.random) {
  const total = Number.isFinite(Number(size)) ? Math.max(1, Math.floor(Number(size))) : 25;
  const arr = Array.from({ length: total }, (_, index) => index + 1);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const random = typeof rng === 'function' ? rng() : Math.random();
    const j = Math.min(i, Math.max(0, Math.floor(random * (i + 1))));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickRandomTarget(remaining, rng = Math.random) {
  if (!Array.isArray(remaining) || !remaining.length) return null;
  const random = typeof rng === 'function' ? rng() : Math.random();
  const index = Math.min(remaining.length - 1, Math.max(0, Math.floor(random * remaining.length)));
  return remaining[index];
}

export function defaultRecords() {
  return {
    mode: 'reaction',
    schulteMode: 'classic',
    sound: true,
    reaction: { bestAvgMs: 0, bestSingleMs: 0, plays: 0 },
    schulte: {
      classic: { bestEffectiveMs: 0, bestTimeMs: 0, bestErrors: 0, plays: 0 },
      mutation: { bestEffectiveMs: 0, bestTimeMs: 0, bestErrors: 0, plays: 0 }
    }
  };
}

export function normalizeRecords(raw) {
  const base = defaultRecords();
  if (!raw || typeof raw !== 'object') return base;

  const positiveNumber = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const nonNegativeInt = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };

  base.mode = raw.mode === 'schulte' ? 'schulte' : 'reaction';
  base.schulteMode = raw.schulteMode === 'mutation' ? 'mutation' : 'classic';
  base.sound = raw.sound !== false;

  const reaction = raw.reaction && typeof raw.reaction === 'object' ? raw.reaction : {};
  base.reaction.bestAvgMs = positiveNumber(reaction.bestAvgMs);
  base.reaction.bestSingleMs = positiveNumber(reaction.bestSingleMs);
  base.reaction.plays = nonNegativeInt(reaction.plays);

  const schulte = raw.schulte && typeof raw.schulte === 'object' ? raw.schulte : {};
  for (const mode of ['classic', 'mutation']) {
    const entry = schulte[mode] && typeof schulte[mode] === 'object' ? schulte[mode] : {};
    base.schulte[mode].bestEffectiveMs = positiveNumber(entry.bestEffectiveMs);
    base.schulte[mode].bestTimeMs = positiveNumber(entry.bestTimeMs);
    base.schulte[mode].bestErrors = nonNegativeInt(entry.bestErrors);
    base.schulte[mode].plays = nonNegativeInt(entry.plays);
  }
  return base;
}

function randomFraction() {
  try {
    if (window.crypto?.getRandomValues) {
      const values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      return values[0] / 4294967296;
    }
  } catch (error) {
    // fall through to Math.random
  }
  return Math.random();
}

function template() {
  return `
  <div class="mod-reflex-shell">
    <div class="mod-reflex-topbar">
      <div class="mod-reflex-tabs" data-project-switch role="group" aria-label="实验项目">
        <span class="mod-reflex-tab-indicator" data-project-indicator aria-hidden="true"></span>
        <button class="mod-reflex-tab" type="button" data-project="reaction" aria-pressed="true">反应测试</button>
        <button class="mod-reflex-tab" type="button" data-project="schulte" aria-pressed="false">舒尔特方格</button>
      </div>
      <div class="mod-reflex-topmeta">
        <span class="mod-reflex-bestline" data-bestline>尚无测试纪录</span>
        <button class="mod-reflex-sound" type="button" data-sound aria-pressed="true" aria-label="关闭游戏提示音" title="关闭游戏提示音">
          <span class="mod-reflex-sound-icon" data-sound-icon aria-hidden="true"></span>
          <span class="mod-reflex-sound-label" data-sound-label>音效 开</span>
        </button>
      </div>
    </div>

    <div class="mod-reflex-view" data-view="reaction">
      <div class="mod-reflex-layout">
        <section class="mod-reflex-stage mod-reflex-stage--reaction" aria-label="反应测试">
          <div class="mod-reflex-dots-row">
            <div class="mod-reflex-dots" data-reaction-dots aria-label="5 轮进度">
              ${Array.from({ length: REACTION_ROUNDS }, (_, index) => `<span class="mod-reflex-dot" data-dot="${index}"></span>`).join('')}
            </div>
            <span class="mod-reflex-round-label" data-round-label>ROUND 0 / 5</span>
          </div>

          <div class="mod-reflex-stimulus" data-stimulus data-state="idle" role="button" tabindex="-1" aria-label="反应测试面板">
            <span class="mod-reflex-stimulus-glow" aria-hidden="true"></span>
            <span class="mod-reflex-stimulus-micro" data-stimulus-micro>READY // 等待开始</span>
            <strong class="mod-reflex-stimulus-big" data-stimulus-big>深呼吸，准备开始</strong>
            <span class="mod-reflex-stimulus-tip" data-stimulus-tip>看到绿色「现在！」立刻点击面板或按空格</span>
          </div>

          <div class="mod-reflex-feedback" data-feedback data-tone="idle" role="status" aria-live="polite">
            <strong class="mod-reflex-feedback-label" data-feedback-label>准备就绪</strong>
            <span class="mod-reflex-feedback-detail" data-feedback-detail>每轮等待 0.8–2.5 秒随机亮灯，共 5 轮</span>
          </div>

          <div class="mod-reflex-result" data-reaction-result hidden>
            <div class="mod-reflex-result-head">
              <span class="mod-reflex-result-kicker">RESULT // 测试完成</span>
              <span class="mod-reflex-rating" data-reaction-rating>稳定输出</span>
            </div>
            <div class="mod-reflex-result-grid">
              <div class="mod-reflex-result-cell"><span>平均反应</span><b data-result-avg>—</b></div>
              <div class="mod-reflex-result-cell"><span>最快单次</span><b data-result-fastest>—</b></div>
              <div class="mod-reflex-result-cell"><span>抢跑次数</span><b data-result-false>0</b></div>
              <div class="mod-reflex-result-cell"><span>最佳平均</span><b data-result-best>—</b></div>
            </div>
            <p class="mod-reflex-result-note" data-result-note></p>
          </div>

          <div class="mod-reflex-actions">
            <button class="mod-reflex-btn mod-reflex-btn--primary" type="button" data-reaction-primary>开始测试 · 5 轮</button>
            <button class="mod-reflex-btn mod-reflex-btn--ghost" type="button" data-reaction-exit hidden>退出测试</button>
          </div>
        </section>

        <aside class="mod-reflex-aside" aria-label="反应测试纪录与规则">
          <div class="mod-reflex-sidecard">
            <p class="mod-reflex-side-title">PERSONAL BEST // 本机纪录</p>
            <div class="mod-reflex-best-grid">
              <div class="mod-reflex-best-cell"><span>最佳平均</span><b data-side-avg>—</b></div>
              <div class="mod-reflex-best-cell"><span>最快单次</span><b data-side-single>—</b></div>
            </div>
            <div class="mod-reflex-side-meta"><span data-side-plays>已完成 0 局</span><span>纯本地纪录</span></div>
          </div>
          <div class="mod-reflex-sidecard">
            <p class="mod-reflex-side-title">HOW TO PLAY // 规则</p>
            <ul class="mod-reflex-rules">
              <li>共 5 轮，等待 0.8–2.5 秒后面板变绿显示「现在！」。</li>
              <li>绿色亮起立刻点击面板，或按空格 / 回车；抢跑本轮重测并累计次数。</li>
              <li>平均反应为主纪录，最快单次为副纪录；成绩只保存在本机。</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>

    <div class="mod-reflex-view" data-view="schulte" hidden>
      <div class="mod-reflex-schulte-head">
        <div class="mod-reflex-subwrap">
          <span class="mod-reflex-sublabel">SCHULTE</span>
          <div class="mod-reflex-subseg" data-schulte-switch role="group" aria-label="舒尔特模式">
            <span class="mod-reflex-subseg-indicator" data-schulte-indicator aria-hidden="true"></span>
            <button class="mod-reflex-submode" type="button" data-schulte-mode="classic" aria-pressed="true">经典模式</button>
            <button class="mod-reflex-submode" type="button" data-schulte-mode="mutation" aria-pressed="false">异变模式</button>
          </div>
        </div>
        <div class="mod-reflex-stats">
          <span class="mod-reflex-stat"><span>用时</span><b data-stat-time>0.00 s</b></span>
          <span class="mod-reflex-stat"><span>进度</span><b data-stat-progress>0 / 25</b></span>
          <span class="mod-reflex-stat"><span>错点</span><b data-stat-errors>0</b></span>
        </div>
      </div>

      <div class="mod-reflex-layout">
        <section class="mod-reflex-stage mod-reflex-board-stage" aria-label="舒尔特方格">
          <div class="mod-reflex-prompt" data-prompt hidden>
            <div class="mod-reflex-prompt-num" data-prompt-num>—</div>
            <div class="mod-reflex-prompt-copy">
              <span class="mod-reflex-stimulus-micro">RANDOM SIGNAL // 随机指令</span>
              <strong class="mod-reflex-prompt-ask" data-prompt-ask>在方格中找到并点击—</strong>
              <p class="mod-reflex-prompt-sub">每点对一个数字，指令立刻换成下一个随机未点数字</p>
            </div>
          </div>

          <div class="mod-reflex-progressline">
            <span class="mod-reflex-progress-label" data-progress-label>CLASSIC // 1 → 25</span>
            <span class="mod-reflex-progress-track"><i class="mod-reflex-progress-fill" data-progress-fill></i></span>
            <span class="mod-reflex-progress-count" data-progress-count>0 / 25</span>
          </div>

          <div class="mod-reflex-board-wrap">
            <div class="mod-reflex-board" data-board data-phase="idle" role="grid" aria-label="舒尔特方格"></div>
            <div class="mod-reflex-board-mask" data-board-mask>
              <span data-board-mask-text>开始测试后揭晓 1–25</span>
            </div>
          </div>

          <div class="mod-reflex-result" data-schulte-result hidden>
            <div class="mod-reflex-result-head">
              <span class="mod-reflex-result-kicker">RESULT // 本局结算</span>
              <span class="mod-reflex-rating" data-schulte-rating>专注在线</span>
            </div>
            <div class="mod-reflex-result-grid">
              <div class="mod-reflex-result-cell"><span>实际用时</span><b data-schulte-result-time>—</b></div>
              <div class="mod-reflex-result-cell"><span>错点</span><b data-schulte-result-errors>0</b></div>
              <div class="mod-reflex-result-cell"><span>有效成绩</span><b data-schulte-result-effective>—</b></div>
              <div class="mod-reflex-result-cell"><span>本模式最佳</span><b data-schulte-result-best>—</b></div>
            </div>
            <p class="mod-reflex-result-note" data-schulte-result-note></p>
          </div>

          <div class="mod-reflex-actions">
            <button class="mod-reflex-btn mod-reflex-btn--primary" type="button" data-schulte-primary>开始测试</button>
            <button class="mod-reflex-btn mod-reflex-btn--ghost" type="button" data-schulte-reset hidden>重置本局</button>
          </div>
        </section>

        <aside class="mod-reflex-aside" aria-label="舒尔特纪录与规则">
          <div class="mod-reflex-sidecard">
            <p class="mod-reflex-side-title">PERSONAL BEST // 本机纪录</p>
            <div class="mod-reflex-best-grid">
              <div class="mod-reflex-best-cell"><span>经典最佳</span><b data-side-classic>—</b></div>
              <div class="mod-reflex-best-cell"><span>异变最佳</span><b data-side-mutation>—</b></div>
            </div>
            <div class="mod-reflex-side-meta"><span>有效成绩 = 用时 + 错点 × 1s</span></div>
          </div>
          <div class="mod-reflex-sidecard" data-rules-classic>
            <p class="mod-reflex-side-title">CLASSIC // 经典规则</p>
            <ul class="mod-reflex-rules">
              <li>5×5 方格内按 1 → 25 的顺序依次点击。</li>
              <li>点错会抖动并计 1 次错点，不影响当前顺序。</li>
              <li>有效成绩 = 实际用时 + 错点 × 1 秒，越低越好。</li>
            </ul>
          </div>
          <div class="mod-reflex-sidecard" data-rules-mutation hidden>
            <p class="mod-reflex-side-title">MUTATION // 异变规则</p>
            <ul class="mod-reflex-rules">
              <li>顶部随机弹出一个未点数字，在方格中找到并点击它。</li>
              <li>点对后该格锁定，立刻刷新下一个随机未点数字。</li>
              <li>点错抖动并计 1 次错点，指令保持不变。</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  </div>

  <dialog class="mod-reflex-dialog" data-confirm-dialog aria-labelledby="mod-reflex-dialog-title">
    <form method="dialog" class="mod-reflex-dialog-card">
      <p class="mod-reflex-dialog-kicker">TEST_IN_PROGRESS // CONFIRM</p>
      <h4 class="mod-reflex-dialog-title" id="mod-reflex-dialog-title" data-dialog-title>当前测试尚未结束</h4>
      <p class="mod-reflex-dialog-copy" data-dialog-copy>切换会放弃本轮进度，确定继续吗？</p>
      <div class="mod-reflex-dialog-actions">
        <button class="mod-reflex-btn mod-reflex-btn--ghost" type="submit" value="cancel" data-dialog-cancel>继续测试</button>
        <button class="mod-reflex-btn mod-reflex-btn--primary" type="submit" value="confirm" data-dialog-confirm>放弃并切换</button>
      </div>
    </form>
  </dialog>`;
}

export function mount(root, context = {}) {
  const controller = new AbortController();
  if (context.signal) {
    if (context.signal.aborted) controller.abort();
    else context.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  const signal = controller.signal;
  root.innerHTML = template();
  root.classList.add('mod-reflex-root');

  const $ = (selector) => root.querySelector(selector);
  const $$ = (selector) => [...root.querySelectorAll(selector)];
  const elements = {
    root,
    shell: $('.mod-reflex-shell'),
    projectSwitch: $('[data-project-switch]'),
    projectIndicator: $('[data-project-indicator]'),
    projectButtons: $$('[data-project]'),
    bestline: $('[data-bestline]'),
    soundButton: $('[data-sound]'),
    soundIcon: $('[data-sound-icon]'),
    soundLabel: $('[data-sound-label]'),
    views: $$('[data-view]'),

    dots: $$('[data-dot]'),
    roundLabel: $('[data-round-label]'),
    stimulus: $('[data-stimulus]'),
    stimulusMicro: $('[data-stimulus-micro]'),
    stimulusBig: $('[data-stimulus-big]'),
    stimulusTip: $('[data-stimulus-tip]'),
    feedback: $('[data-feedback]'),
    feedbackLabel: $('[data-feedback-label]'),
    feedbackDetail: $('[data-feedback-detail]'),
    reactionResult: $('[data-reaction-result]'),
    reactionRating: $('[data-reaction-rating]'),
    resultAvg: $('[data-result-avg]'),
    resultFastest: $('[data-result-fastest]'),
    resultFalse: $('[data-result-false]'),
    resultBest: $('[data-result-best]'),
    resultNote: $('[data-result-note]'),
    reactionPrimary: $('[data-reaction-primary]'),
    reactionExit: $('[data-reaction-exit]'),

    sideAvg: $('[data-side-avg]'),
    sideSingle: $('[data-side-single]'),
    sidePlays: $('[data-side-plays]'),
    sideClassic: $('[data-side-classic]'),
    sideMutation: $('[data-side-mutation]'),

    schulteSwitch: $('[data-schulte-switch]'),
    schulteIndicator: $('[data-schulte-indicator]'),
    schulteButtons: $$('[data-schulte-mode]'),
    schulteSubNodes: $$('.mod-reflex-submode'),
    statTime: $('[data-stat-time]'),
    statProgress: $('[data-stat-progress]'),
    statErrors: $('[data-stat-errors]'),
    prompt: $('[data-prompt]'),
    promptNum: $('[data-prompt-num]'),
    promptAsk: $('[data-prompt-ask]'),
    progressLabel: $('[data-progress-label]'),
    progressFill: $('[data-progress-fill]'),
    progressCount: $('[data-progress-count]'),
    board: $('[data-board]'),
    boardMask: $('[data-board-mask]'),
    boardMaskText: $('[data-board-mask-text]'),
    schulteResult: $('[data-schulte-result]'),
    schulteRating: $('[data-schulte-rating]'),
    schulteResultTime: $('[data-schulte-result-time]'),
    schulteResultErrors: $('[data-schulte-result-errors]'),
    schulteResultEffective: $('[data-schulte-result-effective]'),
    schulteResultBest: $('[data-schulte-result-best]'),
    schulteResultNote: $('[data-schulte-result-note]'),
    schultePrimary: $('[data-schulte-primary]'),
    schulteReset: $('[data-schulte-reset]'),
    rulesClassic: $('[data-rules-classic]'),
    rulesMutation: $('[data-rules-mutation]'),

    dialog: $('[data-confirm-dialog]'),
    dialogTitle: $('[data-dialog-title]'),
    dialogCopy: $('[data-dialog-copy]')
  };

  let disposed = false;
  let records = normalizeRecords(readJSON(RECORDS_KEY, null));
  let currentProject = records.mode;
  let pendingDialogAction = null;
  let pendingDialogResume = false;

  function openConfirm({ title: heading, copy, confirmLabel = '放弃并切换' }, action) {
    const paused = suspendActive();
    if (!elements.dialog || typeof elements.dialog.showModal !== 'function') {
      if (window.confirm(`${heading}\n${copy}`)) {
        pendingDialogResume = false;
        action();
      } else if (paused) {
        resumeActive();
      }
      return;
    }
    pendingDialogAction = action;
    pendingDialogResume = paused;
    elements.dialogTitle.textContent = heading;
    elements.dialogCopy.textContent = copy;
    const confirmBtn = elements.dialog.querySelector('[data-dialog-confirm]');
    if (confirmBtn) confirmBtn.textContent = confirmLabel;
    elements.dialog.returnValue = 'cancel';
    if (!elements.dialog.open) elements.dialog.showModal();
  }

  const timers = new Set();
  function setTrackedTimeout(fn, ms) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!disposed) fn();
    }, ms);
    timers.add(timer);
    return timer;
  }
  function clearTrackedTimer(timer) {
    if (!timer) return;
    window.clearTimeout(timer);
    timers.delete(timer);
  }

  function saveRecords() {
    writeJSON(RECORDS_KEY, records);
  }

  /* ---------------------------------------------------------------------
     Sound cues — synthesized lazily after the first gesture. GO stays silent.
     --------------------------------------------------------------------- */
  let audioCtx = null;
  let audioMaster = null;
  const voices = new Set();

  function ensureAudio() {
    if (disposed || records.sound === false) return null;
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      audioCtx = new AudioCtor();
      audioMaster = audioCtx.createGain();
      audioMaster.gain.value = 0.55;
      audioMaster.connect(audioCtx.destination);
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (error) {
      audioCtx = null;
      audioMaster = null;
    }
    return audioCtx;
  }

  function playTone({
    from,
    to = from,
    type = 'triangle',
    duration = 0.08,
    gain = 0.04,
    delay = 0,
    curve = 'exponential'
  }) {
    const ctx = ensureAudio();
    if (!ctx || !audioMaster) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), start);
    if (to !== from) {
      if (curve === 'linear') osc.frequency.linearRampToValueAtTime(Math.max(20, to), start + duration);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    }
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.02, duration * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(audioMaster);
    voices.add(osc);
    osc.addEventListener('ended', () => voices.delete(osc), { once: true });
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function playNoise({ duration = 0.07, gain = 0.035, delay = 0 }) {
    const ctx = ensureAudio();
    if (!ctx || !audioMaster) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.8;
    amp.gain.value = gain;
    source.buffer = buffer;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(audioMaster);
    const start = ctx.currentTime + delay;
    voices.add(source);
    source.addEventListener('ended', () => voices.delete(source), { once: true });
    source.start(start);
  }

  function playCue(cue) {
    if (disposed || records.sound === false || document.hidden) return;
    switch (cue) {
      case 'tap':
        playTone({ from: 620, to: 540, type: 'triangle', duration: 0.045, gain: 0.032 });
        break;
      case 'toggle-on':
        playTone({ from: 660, to: 660, type: 'sine', duration: 0.06, gain: 0.035 });
        playTone({ from: 990, to: 990, type: 'sine', duration: 0.08, gain: 0.032, delay: 0.06 });
        break;
      case 'start':
        playTone({ from: 392, to: 660, type: 'triangle', duration: 0.13, gain: 0.04 });
        break;
      case 'blip':
        playTone({ from: 880, to: 840, type: 'sine', duration: 0.065, gain: 0.038 });
        break;
      case 'premature':
        playTone({ from: 200, to: 110, type: 'square', duration: 0.14, gain: 0.05 });
        playNoise({ duration: 0.06, gain: 0.03 });
        break;
      case 'correct':
        playTone({ from: 980, to: 920, type: 'triangle', duration: 0.04, gain: 0.026, curve: 'linear' });
        break;
      case 'wrong':
        playTone({ from: 180, to: 120, type: 'square', duration: 0.11, gain: 0.048 });
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
          playTone({ from: freq, to: freq, type: 'triangle', duration: 0.22, gain: 0.048, delay: index * 0.075 });
        });
        break;
      case 'schulteDone':
        [783.99, 987.77, 1318.51].forEach((freq, index) => {
          playTone({ from: freq, to: freq, type: 'triangle', duration: 0.2, gain: 0.045, delay: index * 0.075 });
        });
        break;
      default:
        break;
    }
  }

  function destroyAudio() {
    voices.forEach((node) => {
      try { node.stop(); } catch (error) { /* already ended */ }
    });
    voices.clear();
    if (audioCtx) {
      try { audioCtx.close(); } catch (error) { /* ignore */ }
      audioCtx = null;
      audioMaster = null;
    }
  }

  /* ---------------------------------------------------------------------
     Shared UI: project switch, sound, chrome, best lines
     --------------------------------------------------------------------- */
  const projectIndicator = initModeIndicator({
    container: elements.projectSwitch,
    indicator: elements.projectIndicator,
    buttons: elements.projectButtons,
    signal
  });
  const schulteIndicator = initModeIndicator({
    container: elements.schulteSwitch,
    indicator: elements.schulteIndicator,
    buttons: elements.schulteSubNodes,
    signal
  });

  function soundSvg(enabled) {
    if (enabled) {
      return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.2L12 18V6L7.2 9.5H4z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6"/><path d="M18 6.8a7.4 7.4 0 0 1 0 10.4"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.2L12 18V6L7.2 9.5H4z"/><path d="M16 9.5l5 5"/><path d="M21 9.5l-5 5"/></svg>`;
  }

  function syncSoundUi() {
    const enabled = records.sound !== false;
    elements.soundButton.setAttribute('aria-pressed', String(enabled));
    elements.soundButton.setAttribute('aria-label', enabled ? '关闭游戏提示音' : '开启游戏提示音');
    elements.soundButton.title = enabled ? '关闭游戏提示音' : '开启游戏提示音';
    elements.soundButton.classList.toggle('is-muted', !enabled);
    elements.soundIcon.innerHTML = soundSvg(enabled);
    elements.soundLabel.textContent = enabled ? '音效 开' : '音效 关';
  }

  function updateBestline() {
    if (currentProject === 'reaction') {
      const bestAvg = records.reaction.bestAvgMs;
      const bestSingle = records.reaction.bestSingleMs;
      elements.bestline.textContent = bestAvg > 0
        ? `最佳平均 ${formatMs(bestAvg)} · 最快 ${formatMs(bestSingle)}`
        : '尚无反应测试纪录';
    } else {
      const classic = records.schulte.classic.bestEffectiveMs;
      const mutation = records.schulte.mutation.bestEffectiveMs;
      elements.bestline.textContent = (classic > 0 || mutation > 0)
        ? `经典 ${classic > 0 ? formatSeconds(classic) : '—'} · 异变 ${mutation > 0 ? formatSeconds(mutation) : '—'}`
        : '尚无舒尔特纪录';
    }
  }

  function updateRecordsUi() {
    const reaction = records.reaction;
    elements.sideAvg.textContent = formatMs(reaction.bestAvgMs);
    elements.sideSingle.textContent = formatMs(reaction.bestSingleMs);
    elements.sidePlays.textContent = `已完成 ${reaction.plays} 局`;
    elements.sideClassic.textContent = records.schulte.classic.bestEffectiveMs > 0
      ? formatSeconds(records.schulte.classic.bestEffectiveMs)
      : '—';
    elements.sideMutation.textContent = records.schulte.mutation.bestEffectiveMs > 0
      ? formatSeconds(records.schulte.mutation.bestEffectiveMs)
      : '—';
    updateBestline();
  }

  function syncProjectUi(animate = true) {
    elements.projectButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.project === currentProject));
    });
    elements.views.forEach((view) => {
      view.hidden = view.dataset.view !== currentProject;
    });
    elements.bestline.hidden = false;
    projectIndicator.move(animate);
    window.requestAnimationFrame(() => {
      if (disposed) return;
      if (currentProject === 'schulte') schulteIndicator.refresh();
      else schulteIndicator.refresh();
    });
    updateBestline();
  }

  function setProject(next, { persist = true, animate = true } = {}) {
    if (next !== 'reaction' && next !== 'schulte') return;
    currentProject = next;
    if (persist) {
      records.mode = next;
      saveRecords();
    }
    syncProjectUi(animate);
  }

  /* ---------------------------------------------------------------------
     Reaction test
     --------------------------------------------------------------------- */
  const reaction = {
    active: false,
    phase: 'idle', // idle | waiting | go | false-start | feedback | suspended | done
    round: 0,
    results: [],
    falseStarts: 0,
    timer: 0,
    goFrame: 0,
    goAt: 0
  };

  function clearReactionTimers() {
    if (reaction.timer) {
      clearTrackedTimer(reaction.timer);
      reaction.timer = 0;
    }
    if (reaction.goFrame) {
      window.cancelAnimationFrame(reaction.goFrame);
      reaction.goFrame = 0;
    }
  }

  function setFeedback(label, detail, tone = 'idle') {
    elements.feedbackLabel.textContent = label;
    elements.feedbackDetail.textContent = detail;
    elements.feedback.dataset.tone = tone;
  }

  function syncReactionDots() {
    const completed = reaction.results.length;
    elements.dots.forEach((dot, index) => {
      dot.classList.toggle('is-done', index < completed);
      dot.classList.toggle('is-current', reaction.active && index === reaction.round && index >= completed);
      dot.classList.toggle('is-false', reaction.active && index === reaction.round && reaction.phase === 'false-start');
    });
    if (reaction.phase === 'done') {
      elements.roundLabel.textContent = `ROUND ${REACTION_ROUNDS} / ${REACTION_ROUNDS}`;
    } else if (reaction.active) {
      elements.roundLabel.textContent = `ROUND ${Math.min(reaction.round + 1, REACTION_ROUNDS)} / ${REACTION_ROUNDS}`;
    } else {
      elements.roundLabel.textContent = `ROUND 0 / ${REACTION_ROUNDS}`;
    }
  }

  function setStimulus(state, micro, big, tip) {
    elements.stimulus.dataset.state = state;
    elements.stimulusMicro.textContent = micro;
    elements.stimulusBig.textContent = big;
    elements.stimulusTip.textContent = tip;
  }

  function pulseClass(element, className, duration = 180) {
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
    setTrackedTimeout(() => element.classList.remove(className), duration);
  }

  function resetReactionIdle({ showBest = true } = {}) {
    clearReactionTimers();
    reaction.active = false;
    reaction.phase = 'idle';
    reaction.round = 0;
    reaction.results = [];
    reaction.falseStarts = 0;
    reaction.goAt = 0;

    elements.reactionResult.hidden = true;
    elements.reactionPrimary.disabled = false;
    elements.reactionPrimary.textContent = '开始测试 · 5 轮';
    elements.reactionExit.hidden = true;
    setStimulus('idle', 'READY // 等待开始', '深呼吸，准备开始', '看到绿色「现在！」立刻点击面板或按空格');
    syncReactionDots();

    const bestAvg = records.reaction.bestAvgMs;
    const bestSingle = records.reaction.bestSingleMs;
    setFeedback(
      '准备就绪',
      showBest && bestAvg > 0
        ? `最佳平均 ${formatMs(bestAvg)} · 最快 ${formatMs(bestSingle)}`
        : '每轮等待 0.8–2.5 秒随机亮灯，共 5 轮',
      'idle'
    );
  }

  function renderReactionWaiting() {
    reaction.phase = 'waiting';
    reaction.goAt = 0;
    elements.reactionResult.hidden = true;
    elements.reactionPrimary.disabled = true;
    elements.reactionPrimary.textContent = '等待信号…';
    elements.reactionExit.hidden = false;
    setStimulus(
      'waiting',
      'STANDBY // 等待信号',
      '等待信号…',
      '红色期间不要点击，面板变绿立即响应'
    );
    syncReactionDots();
    const extra = reaction.falseStarts > 0 ? ` · 抢跑 ${reaction.falseStarts} 次` : '';
    setFeedback(`第 ${reaction.round + 1} 轮 · 等待绿光`, `保持专注，信号随时出现${extra}`, 'waiting');
  }

  function scheduleReactionWait() {
    clearReactionTimers();
    if (!reaction.active || disposed) return;
    renderReactionWaiting();
    if (document.activeElement !== elements.stimulus) {
      try { elements.stimulus.focus({ preventScroll: true }); } catch (error) { /* ignore */ }
    }
    const delay = REACTION_WAIT_MIN + Math.floor(randomFraction() * (REACTION_WAIT_MAX - REACTION_WAIT_MIN + 1));
    reaction.timer = setTrackedTimeout(() => {
      reaction.timer = 0;
      triggerReactionGo();
    }, delay);
  }

  function triggerReactionGo() {
    if (!reaction.active || reaction.phase !== 'waiting' || disposed) return;
    reaction.phase = 'go';
    reaction.goAt = 0;
    setStimulus(
      'go',
      'SIGNAL DETECTED // 立即响应',
      '现在！',
      '立刻点击面板，或按空格 / 回车'
    );
    elements.reactionPrimary.disabled = true;
    elements.reactionPrimary.textContent = '现在！';
    elements.reactionExit.hidden = false;
    pulseClass(elements.stimulus, 'is-pulse', 220);
    syncReactionDots();
    setFeedback('就是现在！', '点击面板或按空格 / 回车', 'go');
    reaction.goFrame = window.requestAnimationFrame(() => {
      reaction.goFrame = 0;
      if (reaction.active && reaction.phase === 'go') reaction.goAt = performance.now();
    });
  }

  function handleReactionInput(source) {
    if (!reaction.active || disposed) return false;
    if (reaction.phase === 'waiting') {
      clearReactionTimers();
      reaction.falseStarts += 1;
      reaction.phase = 'false-start';
      const waitRound = reaction.round;
      setStimulus(
        'false-start',
        'TOO EARLY // 抢跑',
        '抢跑！',
        '本轮重测，等绿色「现在！」再点'
      );
      elements.reactionPrimary.disabled = true;
      elements.reactionPrimary.textContent = '等待重测…';
      elements.reactionExit.hidden = false;
      pulseClass(elements.stimulus, 'is-shake', 190);
      syncReactionDots();
      setFeedback(`抢跑 × ${reaction.falseStarts}`, '本轮不计成绩，马上重新等待信号', 'error');
      playCue('premature');
      reaction.timer = setTrackedTimeout(() => {
        reaction.timer = 0;
        if (!reaction.active || disposed) return;
        reaction.round = waitRound;
        scheduleReactionWait();
      }, REACTION_FALSE_START_MS);
      return true;
    }

    if (reaction.phase === 'go') {
      if (!reaction.goAt) return false;
      const rt = Math.max(1, performance.now() - reaction.goAt);
      clearReactionTimers();
      reaction.results.push(rt);
      const completed = reaction.results.length;
      playCue('blip');
      pulseClass(elements.feedback, 'is-pop', 180);
      if (completed >= REACTION_ROUNDS) {
        finishReaction();
        return true;
      }
      reaction.phase = 'feedback';
      const fastestSoFar = Math.min(...reaction.results);
      setStimulus(
        'feedback',
        `ROUND ${reaction.round + 1} // 有效响应`,
        `${Math.round(rt)} ms`,
        `${ratingForReaction(rt)} · 本轮有效`
      );
      elements.reactionPrimary.disabled = true;
      elements.reactionPrimary.textContent = '下一轮准备中…';
      elements.reactionExit.hidden = false;
      syncReactionDots();
      setFeedback(
        `第 ${reaction.round + 1} 轮 ${Math.round(rt)} ms`,
        `${ratingForReaction(rt)} · 目前最快 ${Math.round(fastestSoFar)} ms`,
        'ok'
      );
      reaction.timer = setTrackedTimeout(() => {
        reaction.timer = 0;
        if (!reaction.active || disposed) return;
        reaction.round = reaction.results.length;
        scheduleReactionWait();
      }, REACTION_FEEDBACK_MS);
      return true;
    }
    return false;
  }

  function startReaction() {
    clearReactionTimers();
    reaction.active = true;
    reaction.round = 0;
    reaction.results = [];
    reaction.falseStarts = 0;
    reaction.goAt = 0;
    elements.reactionResult.hidden = true;
    elements.reactionExit.hidden = false;
    playCue('start');
    scheduleReactionWait();
  }

  function finishReaction() {
    clearReactionTimers();
    reaction.active = false;
    reaction.phase = 'done';
    const results = reaction.results.slice();
    const avg = results.reduce((sum, value) => sum + value, 0) / Math.max(1, results.length);
    const fastest = Math.min(...results);
    const rating = ratingForReaction(avg);

    const previousBestAvg = records.reaction.bestAvgMs;
    const previousBestSingle = records.reaction.bestSingleMs;
    const isNewAvg = previousBestAvg <= 0 || avg < previousBestAvg;
    const isNewSingle = previousBestSingle <= 0 || fastest < previousBestSingle;
    if (isNewAvg) records.reaction.bestAvgMs = Math.round(avg);
    if (isNewSingle) records.reaction.bestSingleMs = Math.round(fastest);
    records.reaction.plays += 1;
    saveRecords();
    updateRecordsUi();

    elements.reactionResult.hidden = false;
    elements.reactionRating.textContent = rating;
    elements.resultAvg.textContent = formatMs(avg);
    elements.resultFastest.textContent = formatMs(fastest);
    elements.resultFalse.textContent = `${reaction.falseStarts} 次`;
    elements.resultBest.textContent = formatMs(records.reaction.bestAvgMs);
    const notes = [];
    if (isNewAvg) notes.push('平均反应刷新本机最佳');
    if (isNewSingle) notes.push('最快单次刷新本机纪录');
    elements.resultNote.textContent = notes.length
      ? `NEW RECORD // ${notes.join(' · ')}`
      : `本地最佳平均 ${formatMs(records.reaction.bestAvgMs)}，继续保持节奏。`;
    elements.reactionPrimary.disabled = false;
    elements.reactionPrimary.textContent = '再测一次';
    elements.reactionExit.hidden = true;

    setStimulus(
      'done',
      'COMPLETE // 5 轮完成',
      `${Math.round(avg)} ms`,
      `平均反应 · ${rating}`
    );
    setFeedback('测试完成', `平均 ${formatMs(avg)} · 最快 ${formatMs(fastest)}`, 'done');
    syncReactionDots();
    pulseClass(elements.reactionResult, 'is-enter', 240);
    playCue('win');
  }

  function stopReactionToIdle(notice = '') {
    resetReactionIdle();
    if (notice) setFeedback('已中止本轮', notice, 'warn');
  }

  /* ---------------------------------------------------------------------
     Schulte grid
     --------------------------------------------------------------------- */
  const schulte = {
    mode: records.schulteMode === 'mutation' ? 'mutation' : 'classic',
    active: false,
    phase: 'idle', // idle | running | paused | done
    numbers: [],
    cleared: new Set(),
    nextValue: 1,
    target: null,
    errors: 0,
    startTime: 0,
    pausedAt: 0,
    elapsed: 0,
    frame: 0
  };

  function cancelSchulteFrame() {
    if (schulte.frame) {
      window.cancelAnimationFrame(schulte.frame);
      schulte.frame = 0;
    }
  }

  function currentRemaining() {
    return schulte.numbers.filter((value) => !schulte.cleared.has(value));
  }

  function buildSchulteBoard() {
    const fragment = document.createDocumentFragment();
    schulte.numbers.forEach((value) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mod-reflex-cell';
      button.dataset.cellValue = String(value);
      button.setAttribute('aria-label', `数字 ${value}`);
      button.textContent = String(value);
      fragment.appendChild(button);
    });
    elements.board.replaceChildren(fragment);
    syncBoardState();
  }

  function syncBoardState() {
    const phase = schulte.phase;
    elements.board.dataset.phase = phase;
    const cells = [...elements.board.children];
    cells.forEach((cell) => {
      const value = Number(cell.dataset.cellValue);
      cell.disabled = phase !== 'running';
      cell.classList.toggle('is-cleared', schulte.cleared.has(value));
      cell.setAttribute('aria-disabled', String(phase !== 'running'));
    });
    const maskVisible = phase === 'idle' || phase === 'paused';
    elements.boardMask.hidden = !maskVisible;
    if (phase === 'idle' && !elements.boardMaskText.dataset.notice) {
      elements.boardMaskText.textContent = '开始测试后揭晓 1–25';
    }
    if (phase === 'paused') {
      elements.boardMaskText.textContent = '已暂停 · 返回后继续';
    }
  }

  function updateSchulteStats(elapsedMs = schulte.elapsed) {
    const count = schulte.cleared.size;
    elements.statTime.textContent = formatSeconds(elapsedMs);
    elements.statProgress.textContent = `${count} / 25`;
    elements.statErrors.textContent = String(schulte.errors);
    elements.progressFill.style.width = `${(count / 25) * 100}%`;
    elements.progressCount.textContent = `${count} / 25`;
  }

  function syncSchulteStaticUi() {
    const mutation = schulte.mode === 'mutation';
    elements.schulteButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.schulteMode === schulte.mode));
    });
    elements.rulesClassic.hidden = mutation;
    elements.rulesMutation.hidden = !mutation;
    elements.progressLabel.textContent = mutation ? 'MUTATION // 随机指令' : 'CLASSIC // 1 → 25';
    elements.boardMaskText.dataset.notice = '';
    schulteIndicator.move(true);
    updateSchulteBestNote();
  }

  function updateSchulteBestNote() {
    const best = records.schulte[schulte.mode].bestEffectiveMs;
    if (schulte.phase !== 'running' && schulte.phase !== 'paused') {
      // Only update the idle mask caption; never overwrite an abort notice.
      if (schulte.phase === 'idle' && !elements.boardMaskText.dataset.notice && schulte.cleared.size === 0) {
        elements.boardMaskText.textContent = '开始测试后揭晓 1–25';
      }
    }
    if (schulte.phase === 'done') {
      elements.schulteResultBest.textContent = best > 0 ? formatSeconds(best) : '—';
    }
  }

  function updateSchultePrompt({ animate = false } = {}) {
    const mutation = schulte.mode === 'mutation';
    const show = mutation && (schulte.phase === 'running' || schulte.phase === 'paused');
    elements.prompt.hidden = !show;
    if (!show) return;
    const target = schulte.target ?? '—';
    elements.promptNum.textContent = String(target);
    elements.promptAsk.textContent = `在方格中找到并点击 ${target}`;
    if (animate) pulseClass(elements.prompt, 'is-refreshing', 180);
  }

  function updateSchulteTimer() {
    if (schulte.phase === 'running') {
      schulte.elapsed = Math.max(0, performance.now() - schulte.startTime);
      elements.statTime.textContent = formatSeconds(schulte.elapsed);
    }
  }

  function schulteTick() {
    if (schulte.phase !== 'running') {
      schulte.frame = 0;
      return;
    }
    updateSchulteTimer();
    schulte.frame = window.requestAnimationFrame(schulteTick);
  }

  function resetSchulteToIdle({ notice = '' } = {}) {
    cancelSchulteFrame();
    schulte.active = false;
    schulte.phase = 'idle';
    schulte.cleared = new Set();
    schulte.nextValue = 1;
    schulte.target = null;
    schulte.errors = 0;
    schulte.startTime = 0;
    schulte.pausedAt = 0;
    schulte.elapsed = 0;
    schulte.numbers = Array.from({ length: 25 }, (_, index) => index + 1);

    elements.schulteResult.hidden = true;
    elements.prompt.hidden = true;
    elements.schultePrimary.disabled = false;
    elements.schultePrimary.textContent = '开始测试';
    elements.schulteReset.hidden = true;
    elements.boardMaskText.dataset.notice = notice ? '1' : '';
    elements.boardMaskText.textContent = notice || '开始测试后揭晓 1–25';
    buildSchulteBoard();
    updateSchulteStats(0);
    updateSchultePrompt();
    syncSchulteStaticUi();
  }

  function startSchulte() {
    if (schulte.active) return;
    cancelSchulteFrame();
    schulte.active = true;
    schulte.phase = 'running';
    schulte.numbers = createShuffledGrid(25, randomFraction);
    schulte.cleared = new Set();
    schulte.errors = 0;
    schulte.nextValue = 1;
    schulte.target = schulte.mode === 'mutation'
      ? pickRandomTarget(schulte.numbers, randomFraction)
      : null;
    schulte.pausedAt = 0;
    schulte.elapsed = 0;
    schulte.startTime = performance.now();

    elements.schulteResult.hidden = true;
    elements.boardMaskText.dataset.notice = '';
    elements.schultePrimary.disabled = true;
    elements.schultePrimary.textContent = '测试中…';
    elements.schulteReset.hidden = false;

    buildSchulteBoard();
    updateSchulteStats(0);
    updateSchultePrompt();
    pulseClass(elements.board, 'is-enter', 220);
    playCue('start');
    updateSchulteTimer();
    schulte.frame = window.requestAnimationFrame(schulteTick);
  }

  function finishSchulte() {
    cancelSchulteFrame();
    schulte.elapsed = Math.max(1, performance.now() - schulte.startTime);
    const timeMs = schulte.elapsed;
    const errors = schulte.errors;
    const effective = effectiveSchulteMs(timeMs, errors);
    const rating = ratingForSchulte(effective);
    const mode = schulte.mode;

    schulte.active = false;
    schulte.phase = 'done';
    elements.statTime.textContent = formatSeconds(timeMs);
    syncBoardState();
    updateSchultePrompt();

    const record = records.schulte[mode];
    const previousBest = record.bestEffectiveMs;
    const isNewBest = previousBest <= 0 || effective < previousBest;
    if (isNewBest) {
      record.bestEffectiveMs = Math.round(effective);
      record.bestTimeMs = Math.round(timeMs);
      record.bestErrors = errors;
    }
    record.plays += 1;
    saveRecords();
    updateRecordsUi();

    elements.schulteResult.hidden = false;
    elements.schulteRating.textContent = rating;
    elements.schulteResultTime.textContent = formatSeconds(timeMs);
    elements.schulteResultErrors.textContent = String(errors);
    elements.schulteResultEffective.textContent = formatSeconds(effective);
    elements.schulteResultBest.textContent = formatSeconds(record.bestEffectiveMs);
    elements.schulteResultNote.textContent = isNewBest
      ? 'NEW RECORD // 本模式最佳有效成绩已刷新'
      : `本模式最佳 ${formatSeconds(record.bestEffectiveMs)}，再稳一点就能刷新。`;
    elements.schultePrimary.disabled = false;
    elements.schultePrimary.textContent = '再来一局';
    elements.schulteReset.hidden = false;
    elements.schulteReset.textContent = '重置本局';
    pulseClass(elements.schulteResult, 'is-enter', 240);
    playCue('schulteDone');
  }

  function updateSchulteModeUiOnly() {
    const mutation = schulte.mode === 'mutation';
    elements.schulteButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.schulteMode === schulte.mode));
    });
    elements.rulesClassic.hidden = mutation;
    elements.rulesMutation.hidden = !mutation;
    elements.progressLabel.textContent = mutation ? 'MUTATION // 随机指令' : 'CLASSIC // 1 → 25';
  }

  function setSchulteMode(next, { persist = true, animate = true } = {}) {
    if (next !== 'classic' && next !== 'mutation') return;
    schulte.mode = next;
    if (persist) {
      records.schulteMode = next;
      saveRecords();
    }
    updateSchulteModeUiOnly();
    schulteIndicator.move(animate);
    resetSchulteToIdle();
  }

  function handleCellActivate(cell) {
    if (!schulte.active || schulte.phase !== 'running' || !cell) return;
    const value = Number(cell.dataset.cellValue);
    if (!Number.isFinite(value) || schulte.cleared.has(value)) return;

    const mutation = schulte.mode === 'mutation';
    const expected = mutation ? schulte.target : schulte.nextValue;
    if (value !== expected) {
      schulte.errors += 1;
      elements.statErrors.textContent = String(schulte.errors);
      pulseClass(elements.statErrors, 'is-bump', 160);
      cell.classList.remove('is-wrong');
      void cell.offsetWidth;
      cell.classList.add('is-wrong');
      setTrackedTimeout(() => cell.classList.remove('is-wrong'), 200);
      playCue('wrong');
      return;
    }

    schulte.cleared.add(value);
    cell.classList.add('is-cleared');
    cell.classList.add('is-hit');
    cell.disabled = true;
    cell.setAttribute('aria-disabled', 'true');
    setTrackedTimeout(() => cell.classList.remove('is-hit'), 220);
    playCue('correct');
    pulseClass(elements.statProgress, 'is-bump', 160);

    if (schulte.cleared.size >= 25) {
      updateSchulteStats(performance.now() - schulte.startTime);
      finishSchulte();
      return;
    }

    if (mutation) {
      schulte.target = pickRandomTarget(currentRemaining(), randomFraction);
      updateSchultePrompt({ animate: true });
    } else {
      schulte.nextValue += 1;
    }
    updateSchulteStats();
  }

  /* ---------------------------------------------------------------------
     Suspension / resume (game switch confirm flow) and visibility abort
     --------------------------------------------------------------------- */
  function suspendActive() {
    if (reaction.active) {
      clearReactionTimers();
      reaction.phase = 'suspended';
      setStimulus(
        'suspended',
        'PAUSED // 测试已暂停',
        '已暂停',
        '回到当前页后继续当前轮，已完成的轮次保留'
      );
      elements.reactionPrimary.disabled = true;
      elements.reactionPrimary.textContent = '已暂停';
      elements.reactionExit.hidden = true;
      setFeedback('测试已暂停', '切换游戏或返回后会继续当前轮', 'waiting');
      syncReactionDots();
      return true;
    }
    if (schulte.active && schulte.phase === 'running') {
      cancelSchulteFrame();
      schulte.pausedAt = performance.now();
      schulte.elapsed = Math.max(0, schulte.pausedAt - schulte.startTime);
      schulte.phase = 'paused';
      elements.statTime.textContent = formatSeconds(schulte.elapsed);
      syncBoardState();
      updateSchultePrompt();
      return true;
    }
    return false;
  }

  function resumeActive() {
    if (reaction.phase === 'suspended') {
      reaction.round = reaction.results.length;
      scheduleReactionWait();
      return true;
    }
    if (schulte.active && schulte.phase === 'paused') {
      const now = performance.now();
      schulte.startTime += Math.max(0, now - schulte.pausedAt);
      schulte.pausedAt = 0;
      schulte.phase = 'running';
      syncBoardState();
      updateSchultePrompt();
      schulte.frame = window.requestAnimationFrame(schulteTick);
      return true;
    }
    return false;
  }

  /* ---------------------------------------------------------------------
     Event listeners
     --------------------------------------------------------------------- */
  elements.projectButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const next = button.dataset.project;
      if (next === currentProject) return;
      if (reaction.active || schulte.active) {
        openConfirm(
          {
            title: '当前测试尚未结束',
            copy: '切换实验项目会放弃本轮测试进度，确定切换吗？',
            confirmLabel: '放弃并切换'
          },
          () => {
            resetReactionIdle();
            resetSchulteToIdle();
            setProject(next);
            playCue('tap');
          }
        );
        return;
      }
      setProject(next);
      playCue('tap');
    });
  });

  elements.soundButton.addEventListener('click', () => {
    const next = records.sound === false;
    records.sound = next;
    saveRecords();
    syncSoundUi();
    if (next) playCue('toggle-on');
  });

  elements.stimulus.addEventListener('pointerdown', (event) => {
    ensureAudio();
    if (!reaction.active) return;
    if (reaction.phase === 'waiting' || reaction.phase === 'go') {
      event.preventDefault();
      handleReactionInput('pointer');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (disposed || !reaction.active) return;
    if (event.code !== 'Space' && event.code !== 'Enter') return;
    if (event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest('button, dialog, input, textarea, select')) return;
    }
    if (reaction.phase === 'waiting' || reaction.phase === 'go') {
      event.preventDefault();
      handleReactionInput('key');
    }
  }, { signal });

  document.addEventListener('pointerdown', () => {
    if (!disposed) ensureAudio();
  }, { signal, capture: true });

  elements.reactionPrimary.addEventListener('click', () => {
    if (reaction.active) return;
    startReaction();
  });

  elements.reactionExit.addEventListener('click', () => {
    if (!reaction.active) return;
    stopReactionToIdle('已主动退出本次测试，未记录成绩。');
    playCue('tap');
  });

  elements.schulteSubNodes.forEach((button) => {
    button.addEventListener('click', () => {
      const next = button.dataset.schulteMode;
      if (next === schulte.mode) return;
      if (schulte.active) {
        openConfirm(
          {
            title: '当前舒尔特测试尚未结束',
            copy: '切换模式会放弃本局进度，确定切换吗？',
            confirmLabel: '放弃并切换'
          },
          () => {
            resetSchulteToIdle();
            setSchulteMode(next);
            playCue('tap');
          }
        );
        return;
      }
      setSchulteMode(next);
      playCue('tap');
    });
  });

  elements.schultePrimary.addEventListener('click', () => {
    if (schulte.active) return;
    startSchulte();
  });

  elements.schulteReset.addEventListener('click', () => {
    if (schulte.active && (schulte.cleared.size > 0 || schulte.errors > 0)) {
      openConfirm(
        {
          title: '重置当前舒尔特对局？',
          copy: '本局计时与已经点掉的数字会被清空，确定重新开始吗？',
          confirmLabel: '重置本局'
        },
        () => {
          resetSchulteToIdle();
          playCue('tap');
        }
      );
      return;
    }
    resetSchulteToIdle();
    playCue('tap');
  });

  elements.board.addEventListener('click', (event) => {
    const cell = event.target instanceof Element ? event.target.closest('.mod-reflex-cell') : null;
    if (!cell || !elements.board.contains(cell)) return;
    handleCellActivate(cell);
  });

  elements.dialog?.addEventListener('close', () => {
    const action = pendingDialogAction;
    const shouldResume = pendingDialogResume;
    pendingDialogAction = null;
    pendingDialogResume = false;
    if (elements.dialog.returnValue === 'confirm' && action) {
      action();
    } else if (shouldResume) {
      resumeActive();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || disposed) return;
    if (reaction.active) {
      stopReactionToIdle('页面切到后台，本轮已中止且未记录成绩，请重新开始。');
    }
    if (schulte.active) {
      resetSchulteToIdle({ notice: '页面切到后台，本局已中止，请重新开始' });
    }
  }, { signal });

  /* ---------------------------------------------------------------------
     Mobile one-screen alignment (matches freecell / wuyiba behaviour)
     --------------------------------------------------------------------- */
  function alignRoot() {
    if (disposed) return;
    const compact = window.matchMedia('(max-width: 900px), (max-height: 520px)').matches;
    if (!compact) return;
    const header = document.querySelector('.site-header');
    const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const rect = elements.root.getBoundingClientRect();
    const targetTop = window.scrollY + rect.top - headerBottom - 4;
    if (Math.abs(targetTop - window.scrollY) < 2) return;
    window.scrollTo({ top: Math.max(0, targetTop), behavior: 'auto' });
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(alignRoot, 140);
  }, { signal });

  /* ---------------------------------------------------------------------
     Boot
     --------------------------------------------------------------------- */
  syncSoundUi();
  elements.schulteSubNodes.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.schulteMode === schulte.mode));
  });
  resetReactionIdle();
  resetSchulteToIdle();
  updateRecordsUi();
  setProject(currentProject, { persist: false, animate: false });
  const bootTimer = setTrackedTimeout(alignRoot, 60);

  function cleanup() {
    if (disposed) return;
    disposed = true;
    controller.abort();
    clearReactionTimers();
    cancelSchulteFrame();
    clearTrackedTimer(bootTimer);
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    window.clearTimeout(resizeTimer);
    if (elements.dialog?.open) elements.dialog.close('cancel');
    destroyAudio();
    root.classList.remove('mod-reflex-root');
    root.replaceChildren();
  }

  cleanup.isInProgress = () => reaction.active || schulte.active;
  cleanup.suspend = () => suspendActive();
  cleanup.resume = () => resumeActive();
  return cleanup;
}
