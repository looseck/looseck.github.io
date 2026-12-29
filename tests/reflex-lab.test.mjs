/**
 * 神经反应实验室（reflex-lab）回归：
 * 1. 元数据单一数据源（GAMES）字段完整、封面/JS/CSS 齐全、app.js 注册正确；
 * 2. 评级 / 有效成绩 / 洗牌 / 随机目标 / 纪录归一化纯逻辑；
 * 3. 桌面挂载：5 轮进度、双项目切换胶囊、舒尔特 5×5 与侧栏布局；
 * 4. 反应测试完整流程：抢跑重测、GO 纯视觉不发声、空格/指针响应、5 轮结算与本地纪录持久化；
 * 5. 舒尔特经典模式：错点抖动计次、1→25 顺序、有效成绩 = 用时 + 错点 × 1s、结算与最佳纪录；
 * 6. 舒尔特异变模式：随机目标指令、点对锁定刷新下一目标、点错指令不变、独立纪录；
 * 7. 测试进行中切换项目 / 模式 / 重置确认弹窗（取消恢复、确认放弃），以及全局切游戏确认的 suspend / resume 协议；
 * 8. 手机端一屏显矩阵（390×844 / 390×722 / 380×682 / 375×667 / 360×640 / 320×568）与横屏 844×390 无横向溢出、触控 ≥44px；
 * 9. 减弱动效：指示器与等待呼吸动效降级；音效开关状态持久化。
 * 运行：node tests/reflex-lab.test.mjs --chrome <path>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite, sleep } from './helpers/browser.mjs';
import { GAMES } from '../data.js';
import {
  id as moduleId,
  title as moduleTitle,
  status as moduleStatus,
  RECORDS_KEY,
  REACTION_ROUNDS,
  REACTION_RATINGS,
  SCHULTE_RATINGS,
  ratingForReaction,
  ratingForSchulte,
  effectiveSchulteMs,
  formatMs,
  formatSeconds,
  createShuffledGrid,
  pickRandomTarget,
  defaultRecords,
  normalizeRecords
} from '../modules/games/reflex-lab.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'reflex-lab' });
const { js, waitFor, check } = t;
let code = 1;

const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
const pointerDown = (selector) => js(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse' }));
  return true;
})()`);
const pressKey = (codeName) => js(`(() => {
  const ev = new KeyboardEvent('keydown', { code: ${JSON.stringify(codeName)}, key: ${JSON.stringify(codeName === 'Space' ? ' ' : 'Enter')}, bubbles: true, cancelable: true });
  document.dispatchEvent(ev);
  return ev.defaultPrevented;
})()`);
const mountReady = () => waitFor(`Boolean(document.querySelector('.mod-reflex-root')) && document.querySelectorAll('.mod-reflex-cell').length === 25`, 6000);
const stimulusState = () => js(`document.querySelector('[data-stimulus]')?.dataset.state || ''`);
const readRecords = () => js(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null'); } catch { return null; } })()`);
const installAudioProbe = () => js(`(() => {
  window.__reflexProbe = { ctx: 0, osc: 0, buf: 0 };
  const Orig = window.AudioContext || window.webkitAudioContext;
  if (!Orig) return false;
  if (!window.__reflexProbeWrapped) {
    window.__reflexProbeWrapped = true;
    const Wrapped = function(...args) {
      const ctx = new Orig(...args);
      window.__reflexProbe.ctx += 1;
      window.__reflexCtx = ctx;
      return ctx;
    };
    Wrapped.prototype = Orig.prototype;
    window.AudioContext = Wrapped;
    const proto = Orig.prototype;
    const origOsc = proto.createOscillator;
    proto.createOscillator = function() {
      window.__reflexProbe.osc += 1;
      return origOsc.apply(this, arguments);
    };
    const origBuf = proto.createBufferSource;
    proto.createBufferSource = function() {
      window.__reflexProbe.buf += 1;
      return origBuf.apply(this, arguments);
    };
  }
  return true;
})()`);
const resetAudioProbe = () => js(`(() => { if (window.__reflexProbe) window.__reflexProbe = { ctx: 0, osc: 0, buf: 0 }; return window.__reflexProbe || null; })()`);
const freshReflex = async (route = 'game/reflex-lab', wait = 650) => {
  await t.goto('portals', 200);
  await js(`localStorage.clear()`);
  await t.goto(route, wait);
  return mountReady();
};

try {
  // ---------- 1. 静态契约 ----------
  const game = GAMES.find((item) => item.id === 'reflex-lab');
  check('GAMES 收录第五款游戏 reflex-lab', Boolean(game));
  check('reflex-lab 元数据字段完整且为第 5 张可玩主推卡',
    Boolean(game)
      && game.title === '神经反应实验室'
      && game.status === 'available'
      && game.featured === true
      && game.order === 5
      && game.accent === '#7dff9b'
      && typeof game.summary === 'string' && game.summary.includes('舒尔特')
      && Array.isArray(game.tags) && game.tags.includes('反应测试') && game.tags.includes('舒尔特方格')
      && game.cover === 'assets/covers/reflex-lab.svg',
    JSON.stringify(game));
  check('reflex-lab 模块导出 id/title/status 与 data.js 一致',
    moduleId === 'reflex-lab' && moduleTitle === game?.title && moduleStatus === game?.status,
    JSON.stringify({ moduleId, moduleTitle, moduleStatus }));
  check('reflex-lab 模块 JS/CSS 与封面文件存在',
    fs.existsSync(path.join(ROOT, 'modules/games/reflex-lab.js'))
      && fs.existsSync(path.join(ROOT, 'modules/games/reflex-lab.css'))
      && fs.existsSync(path.join(ROOT, 'assets/covers/reflex-lab.svg')));
  const appSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  check('app.js 已注册 GAME_MODULES 与 MODULE_STYLES',
    /GAME_MODULES[\s\S]*?'reflex-lab': \(\) => import\('\.\/modules\/games\/reflex-lab\.js'\)/.test(appSource)
      && /MODULE_STYLES[\s\S]*?'reflex-lab': 'modules\/games\/reflex-lab\.css'/.test(appSource));

  // ---------- 2. 纯逻辑 ----------
  check('反应测试评级边界正确',
    ratingForReaction(180) === '超频反射'
      && ratingForReaction(220) === '超频反射'
      && ratingForReaction(221) === '闪电神经'
      && ratingForReaction(260) === '闪电神经'
      && ratingForReaction(261) === '稳定输出'
      && ratingForReaction(310) === '稳定输出'
      && ratingForReaction(311) === '正常发挥'
      && ratingForReaction(380) === '正常发挥'
      && ratingForReaction(381) === '需要充电'
      && REACTION_RATINGS.length === 5);
  check('舒尔特评级边界正确',
    ratingForSchulte(20000) === '视觉雷达'
      && ratingForSchulte(20001) === '专注在线'
      && ratingForSchulte(28000) === '专注在线'
      && ratingForSchulte(28001) === '稳步完成'
      && ratingForSchulte(38000) === '稳步完成'
      && ratingForSchulte(38001) === '继续训练'
      && SCHULTE_RATINGS.length === 4);
  check('有效成绩 = 用时 + 错点 × 1000ms',
    effectiveSchulteMs(20123, 2) === 22123
      && effectiveSchulteMs(15000, 0) === 15000
      && effectiveSchulteMs(-10, -2) === 0);
  const makeRng = () => { let s = 42; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };
  const grid = createShuffledGrid(25, makeRng());
  const grid2 = createShuffledGrid(25, makeRng());
  check('5×5 洗牌生成 1–25 的完整排列且可复现',
    grid.length === 25
      && new Set(grid).size === 25
      && grid.every((n) => Number.isInteger(n) && n >= 1 && n <= 25)
      && grid.join(',') === grid2.join(','),
    JSON.stringify({ grid, grid2 }));
  check('随机目标只从剩余数字中抽取且空列表返回 null',
    pickRandomTarget([3, 9, 21], () => 0) === 3
      && pickRandomTarget([3, 9, 21], () => 0.99) === 21
      && pickRandomTarget([], () => 0.5) === null);
  const defaults = defaultRecords();
  const fallback = normalizeRecords({ mode: 'x', schulteMode: 'x', sound: 'yes', reaction: { bestAvgMs: -3, plays: '2' } });
  check('纪录归一化回退非法值并保留合法数据',
    defaults.reaction.plays === 0
      && fallback.mode === 'reaction'
      && fallback.schulteMode === 'classic'
      && fallback.sound === true
      && fallback.reaction.bestAvgMs === 0
      && fallback.reaction.bestSingleMs === 0
      && fallback.reaction.plays === 2
      && fallback.schulte.classic.plays === 0
      && normalizeRecords(null).mode === 'reaction'
      && normalizeRecords({ sound: false, mode: 'schulte', schulteMode: 'mutation' }).sound === false);

  // ---------- 3. 桌面挂载 ----------
  await t.setViewport(1280, 900, { mobile: false });
  await freshReflex();
  const desktop = await js(`(() => {
    const root = document.querySelector('.mod-reflex-root');
    const r = root.getBoundingClientRect();
    const stage = document.querySelector('[data-view="reaction"] .mod-reflex-stage').getBoundingClientRect();
    const aside = document.querySelector('[data-view="reaction"] .mod-reflex-aside');
    const asideRect = aside.getBoundingClientRect();
    const switcher = [...document.querySelectorAll('[data-game-switch]')].map((el) => el.dataset.gameSwitch);
    return {
      root: { w: r.width, h: r.height },
      sideBySide: Math.abs(stage.top - asideRect.top) < 4 && asideRect.left > stage.left + 100,
      asideDisplay: getComputedStyle(aside).display,
      tabs: [...document.querySelectorAll('[data-project]')].map((b) => ({ id: b.dataset.project, pressed: b.getAttribute('aria-pressed') })),
      dots: document.querySelectorAll('[data-dot]').length,
      viewReactionHidden: document.querySelector('[data-view="reaction"]').hidden,
      viewSchulteHidden: document.querySelector('[data-view="schulte"]').hidden,
      cells: document.querySelectorAll('.mod-reflex-cell').length,
      primaryText: document.querySelector('[data-reaction-primary]').textContent.trim(),
      switcher,
      title: document.querySelector('.detail-title')?.textContent.trim(),
      overflow: document.documentElement.scrollWidth > innerWidth + 1
    };
  })()`);
  check('桌面挂载：标题/切换条/双列布局/5 个圆点/25 个舒尔特格就绪',
    Boolean(desktop.title) && desktop.title.startsWith('神经反应实验室')
      && desktop.switcher.length === 5 && desktop.switcher.includes('reflex-lab')
      && desktop.tabs.length === 2 && desktop.tabs[0].pressed === 'true' && desktop.tabs[1].pressed === 'false'
      && desktop.dots === 5
      && desktop.viewReactionHidden === false && desktop.viewSchulteHidden === true
      && desktop.cells === 25
      && desktop.primaryText === '开始测试 · 5 轮'
      && desktop.sideBySide && desktop.asideDisplay === 'flex'
      && !desktop.overflow,
    JSON.stringify(desktop));
  await waitFor(`document.querySelector('[data-project-indicator]')?.classList.contains('is-ready') === true`, 1500);
  const indicatorDescriptor = await js(`(() => { const el = document.querySelector('[data-project-indicator]'); const r = el.getBoundingClientRect(); return { ready: el.classList.contains('is-ready'), w: r.width, h: r.height }; })()`);
  check('桌面项目切换滑块已定位到当前按钮',
    indicatorDescriptor.ready && indicatorDescriptor.w > 60 && indicatorDescriptor.h >= 30,
    JSON.stringify(indicatorDescriptor));

  // ---------- 4. 反应测试完整流程 ----------
  await installAudioProbe();
  const ctxBefore = await js(`window.__reflexProbe.ctx`);
  check('加载与挂载阶段不创建 AudioContext', ctxBefore === 0, String(ctxBefore));

  await click('[data-reaction-primary]');
  await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'waiting'`, 1200);
  const waitingUi = await js(`(() => ({
    state: document.querySelector('[data-stimulus]').dataset.state,
    primaryDisabled: document.querySelector('[data-reaction-primary]').disabled,
    primaryText: document.querySelector('[data-reaction-primary]').textContent.trim(),
    exitHidden: document.querySelector('[data-reaction-exit]').hidden,
    activeDot: document.querySelector('[data-dot="0"]').classList.contains('is-current'),
    round: document.querySelector('[data-round-label]').textContent.trim(),
    probe: window.__reflexProbe
  }))()`);
  check('反应测试开始：进入等待、禁用主按钮、显示退出、第 1 轮高亮并播放开始提示音',
    waitingUi.state === 'waiting'
      && waitingUi.primaryDisabled === true
      && waitingUi.exitHidden === false
      && waitingUi.activeDot === true
      && waitingUi.round === 'ROUND 1 / 5'
      && waitingUi.probe.ctx === 1 && waitingUi.probe.osc >= 1,
    JSON.stringify(waitingUi));

  await pointerDown('[data-stimulus]');
  await sleep(40);
  const falseStartUi = await js(`(() => ({
    state: document.querySelector('[data-stimulus]').dataset.state,
    micro: document.querySelector('[data-stimulus-micro]').textContent.trim(),
    big: document.querySelector('[data-stimulus-big]').textContent.trim(),
    feedback: document.querySelector('[data-feedback-label]').textContent.trim(),
    detail: document.querySelector('[data-feedback-detail]').textContent.trim(),
    dotFalse: document.querySelector('[data-dot="0"]').classList.contains('is-false'),
    tone: document.querySelector('[data-feedback]').dataset.tone,
    shake: document.querySelector('[data-stimulus]').classList.contains('is-shake')
  }))()`);
  check('等待期点击判抢跑：红色抢跑态、抖动、轮次重测、本轮不计进度',
    falseStartUi.state === 'false-start'
      && falseStartUi.micro.includes('抢跑')
      && falseStartUi.big.includes('抢跑')
      && falseStartUi.feedback.includes('抢跑 × 1')
      && falseStartUi.dotFalse === true
      && falseStartUi.tone === 'error',
    JSON.stringify(falseStartUi));
  const resumedWaiting = await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'waiting'`, 2200);
  check('抢跑后自动回到同一轮等待', resumedWaiting);
  await resetAudioProbe();
  const gotGo = await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'go'`, 4200);
  const goUi = await js(`(() => ({
    state: document.querySelector('[data-stimulus]').dataset.state,
    big: document.querySelector('[data-stimulus-big]').textContent.trim(),
    probe: window.__reflexProbe
  }))()`);
  check('GO 亮起为纯视觉：不产生新的提示音振荡器',
    gotGo && goUi.state === 'go' && goUi.big === '现在！' && goUi.probe.osc === 0 && goUi.probe.buf === 0,
    JSON.stringify(goUi));

  // 第 1 轮用指针响应，后 4 轮使用空格响应
  await pointerDown('[data-stimulus]');
  const firstResponded = await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'feedback'`, 500);
  await sleep(40);
  const feedbackUi = await js(`(() => ({ state: document.querySelector('[data-stimulus]').dataset.state, micro: document.querySelector('[data-stimulus-micro]').textContent, big: document.querySelector('[data-stimulus-big]').textContent, probe: window.__reflexProbe }))()`);
  check('GO 后点击响应：记录有效成绩并进入轮间反馈，提示音轻响一次',
    firstResponded && feedbackUi.state === 'feedback'
      && /\d+\s*ms/.test(feedbackUi.big)
      && feedbackUi.probe.osc >= 1,
    JSON.stringify(feedbackUi));

  for (let round = 2; round <= REACTION_ROUNDS; round += 1) {
    const ready = await waitFor(`['waiting', 'go'].includes(document.querySelector('[data-stimulus]').dataset.state)`, 2500);
    const go = await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'go'`, 4200);
    if (!ready || !go) break;
    const prevented = await pressKey('Space');
    if (!prevented) break;
    if (round < REACTION_ROUNDS) {
      await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'feedback'`, 600);
    }
  }
  const done = await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'done' && !document.querySelector('[data-reaction-result]').hidden`, 4500);
  const reactionResult = await js(`(() => {
    const val = (sel) => document.querySelector(sel)?.textContent.trim() || '';
    const result = document.querySelector('[data-reaction-result]');
    const dots = [...document.querySelectorAll('[data-dot]')].map((dot) => dot.classList.contains('is-done'));
    return {
      done: document.querySelector('[data-stimulus]').dataset.state,
      resultVisible: !result.hidden,
      avg: val('[data-result-avg]'),
      fastest: val('[data-result-fastest]'),
      falseCount: val('[data-result-false]'),
      best: val('[data-result-best]'),
      rating: val('[data-reaction-rating]'),
      note: val('[data-result-note]'),
      primary: val('[data-reaction-primary]'),
      primaryDisabled: document.querySelector('[data-reaction-primary]').disabled,
      exitHidden: document.querySelector('[data-reaction-exit]').hidden,
      dotsDone: dots,
      round: val('[data-round-label]'),
      sideAvg: val('[data-side-avg]'),
      sideSingle: val('[data-side-single]'),
      sidePlays: val('[data-side-plays]'),
      bestline: val('[data-bestline]'),
      records: JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null')
    };
  })()`);
  const avgNum = parseInt(reactionResult.avg, 10);
  const fastestNum = parseInt(reactionResult.fastest, 10);
  const expectedRating = ratingForReaction(avgNum);
  check('反应测试 5 轮完成：结算面板、评级、平均/最快/抢跑统计与本地纪录',
    done
      && reactionResult.done === 'done' && reactionResult.resultVisible === true
      && Number.isFinite(avgNum) && avgNum > 0
      && Number.isFinite(fastestNum) && fastestNum > 0 && fastestNum <= avgNum
      && reactionResult.falseCount === '1 次'
      && reactionResult.rating === expectedRating
      && reactionResult.primary === '再测一次' && reactionResult.primaryDisabled === false
      && reactionResult.exitHidden === true
      && reactionResult.dotsDone.every(Boolean)
      && reactionResult.round === 'ROUND 5 / 5'
      && reactionResult.note.includes('NEW RECORD')
      && reactionResult.records?.reaction?.plays === 1
      && reactionResult.records?.reaction?.bestAvgMs === avgNum
      && reactionResult.records?.reaction?.bestSingleMs === fastestNum
      && reactionResult.sideAvg === reactionResult.avg
      && reactionResult.sideSingle === reactionResult.fastest
      && reactionResult.sidePlays === '已完成 1 局'
      && reactionResult.bestline.includes('最佳平均'),
    JSON.stringify(reactionResult));

  // 刷新后纪录持久化
  await t.goto('game/reflex-lab', 750);
  await mountReady();
  const persisted = await js(`(() => ({
    state: document.querySelector('[data-stimulus]').dataset.state,
    primary: document.querySelector('[data-reaction-primary]').textContent.trim(),
    resultHidden: document.querySelector('[data-reaction-result]').hidden,
    sideAvg: document.querySelector('[data-side-avg]').textContent.trim(),
    sideSingle: document.querySelector('[data-side-single]').textContent.trim(),
    sidePlays: document.querySelector('[data-side-plays]').textContent.trim(),
    feedbackDetail: document.querySelector('[data-feedback-detail]').textContent.trim(),
    bestline: document.querySelector('[data-bestline]').textContent.trim(),
    records: JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null')
  }))()`);
  check('刷新后反应测试本机纪录保留并回显在侧栏/顶栏/提示行',
    persisted.state === 'idle'
      && persisted.primary === '开始测试 · 5 轮'
      && persisted.resultHidden === true
      && persisted.sideAvg === formatMs(persisted.records.reaction.bestAvgMs)
      && persisted.sideSingle === formatMs(persisted.records.reaction.bestSingleMs)
      && persisted.sidePlays === '已完成 1 局'
      && persisted.feedbackDetail.includes(`最佳平均 ${formatMs(persisted.records.reaction.bestAvgMs)}`)
      && persisted.bestline.includes(`最佳平均 ${formatMs(persisted.records.reaction.bestAvgMs)}`),
    JSON.stringify(persisted));

  // 退出测试：不计成绩
  await click('[data-reaction-primary]');
  await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'waiting'`, 1200);
  await click('[data-reaction-exit]');
  await sleep(60);
  const exited = await js(`(() => ({
    state: document.querySelector('[data-stimulus]').dataset.state,
    feedback: document.querySelector('[data-feedback-label]').textContent.trim(),
    detail: document.querySelector('[data-feedback-detail]').textContent.trim(),
    primary: document.querySelector('[data-reaction-primary]').textContent.trim(),
    exitHidden: document.querySelector('[data-reaction-exit]').hidden,
    plays: JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null')?.reaction?.plays
  }))()`);
  check('主动退出反应测试回到待开始且不增加局数',
    exited.state === 'idle'
      && exited.feedback === '已中止本轮'
      && exited.primary === '开始测试 · 5 轮'
      && exited.exitHidden === true
      && exited.plays === 1,
    JSON.stringify(exited));

  // ---------- 5. 舒尔特经典模式 ----------
  await click('[data-project="schulte"]');
  await waitFor(`!document.querySelector('[data-view="schulte"]').hidden`, 600);
  await waitFor(`document.querySelector('[data-schulte-indicator]')?.classList.contains('is-ready') === true`, 1500);
  const schulteIdle = await js(`(() => {
    const indicator = document.querySelector('[data-schulte-indicator]').getBoundingClientRect();
    return {
      mode: [...document.querySelectorAll('[data-schulte-mode]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.schulteMode),
      indicator: { w: indicator.width, h: indicator.height },
      boardPhase: document.querySelector('[data-board]').dataset.phase,
      maskHidden: document.querySelector('[data-board-mask]').hidden,
      cells: document.querySelectorAll('.mod-reflex-cell').length,
      primary: document.querySelector('[data-schulte-primary]').textContent.trim(),
      resetHidden: document.querySelector('[data-schulte-reset]').hidden,
      promptHidden: document.querySelector('[data-prompt]').hidden,
      rulesClassicHidden: document.querySelector('[data-rules-classic]').hidden,
      rulesMutationHidden: document.querySelector('[data-rules-mutation]').hidden
    };
  })()`);
  check('舒尔特经典待开始：子模式滑块就绪、25 格遮罩、规则与按钮正确',
    schulteIdle.mode.join(',') === 'classic'
      && schulteIdle.indicator.w > 50 && schulteIdle.indicator.h >= 30
      && schulteIdle.boardPhase === 'idle'
      && schulteIdle.maskHidden === false
      && schulteIdle.cells === 25
      && schulteIdle.primary === '开始测试'
      && schulteIdle.resetHidden === true
      && schulteIdle.promptHidden === true
      && schulteIdle.rulesClassicHidden === false && schulteIdle.rulesMutationHidden === true,
    JSON.stringify(schulteIdle));

  await click('[data-schulte-primary]');
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 800);
  await sleep(140);
  const classicRunning = await js(`(() => ({
    phase: document.querySelector('[data-board]').dataset.phase,
    maskHidden: document.querySelector('[data-board-mask]').hidden,
    time: document.querySelector('[data-stat-time]').textContent.trim(),
    progress: document.querySelector('[data-stat-progress]').textContent.trim(),
    errors: document.querySelector('[data-stat-errors]').textContent.trim(),
    primaryDisabled: document.querySelector('[data-schulte-primary]').disabled,
    primary: document.querySelector('[data-schulte-primary]').textContent.trim(),
    resetHidden: document.querySelector('[data-schulte-reset]').hidden,
    enabledCells: [...document.querySelectorAll('.mod-reflex-cell')].every((c) => !c.disabled),
    promptHidden: document.querySelector('[data-prompt]').hidden,
    numbers: [...document.querySelectorAll('.mod-reflex-cell')].map((c) => Number(c.dataset.cellValue))
  }))()`);
  check('经典模式开始：揭晓 1–25 随机排列、计时运行、25 格可点、主按钮测试中、显示重置',
    classicRunning.phase === 'running'
      && classicRunning.maskHidden === true
      && parseFloat(classicRunning.time) > 0.08
      && classicRunning.progress === '0 / 25'
      && classicRunning.errors === '0'
      && classicRunning.primaryDisabled === true && classicRunning.primary === '测试中…'
      && classicRunning.resetHidden === false
      && classicRunning.enabledCells === true
      && classicRunning.promptHidden === true
      && new Set(classicRunning.numbers).size === 25
      && classicRunning.numbers.every((n) => n >= 1 && n <= 25),
    JSON.stringify(classicRunning));

  // 点错：抖动 + 错点 +1，进度不变
  const wrongClick = await js(`(() => {
    const cell = document.querySelector('.mod-reflex-cell[data-cell-value="2"]');
    cell.click();
    return { wrongClass: cell.classList.contains('is-wrong'), errors: document.querySelector('[data-stat-errors]').textContent.trim(), progress: document.querySelector('[data-stat-progress]').textContent.trim() };
  })()`);
  check('经典模式点错：抖动标记、错点 +1、进度保持 0 / 25',
    wrongClick.wrongClass && wrongClick.errors === '1' && wrongClick.progress === '0 / 25',
    JSON.stringify(wrongClick));
  await sleep(240);
  const wrongCleared = await js(`!document.querySelector('.mod-reflex-cell[data-cell-value="2"]').classList.contains('is-wrong')`);
  check('点错抖动结束后自动清除错误标记', wrongCleared);

  // 依次点击 1 → 25
  await js(`(() => { const root = document.querySelector('.mod-reflex-root'); for (let n = 1; n <= 25; n += 1) root.querySelector('.mod-reflex-cell[data-cell-value="' + n + '"]').click(); })()`);
  await waitFor(`!document.querySelector('[data-schulte-result]').hidden`, 800);
  const classicDone = await js(`(() => {
    const val = (sel) => document.querySelector(sel)?.textContent.trim() || '';
    const records = JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null');
    const disabled = [...document.querySelectorAll('.mod-reflex-cell')].every((c) => c.disabled);
    const cleared = document.querySelectorAll('.mod-reflex-cell.is-cleared').length;
    return {
      phase: document.querySelector('[data-board]').dataset.phase,
      resultVisible: !document.querySelector('[data-schulte-result]').hidden,
      time: val('[data-schulte-result-time]'),
      errors: val('[data-schulte-result-errors]'),
      effective: val('[data-schulte-result-effective]'),
      best: val('[data-schulte-result-best]'),
      rating: val('[data-schulte-rating]'),
      note: val('[data-schulte-result-note]'),
      primary: val('[data-schulte-primary]'),
      reset: val('[data-schulte-reset]'),
      resetHidden: document.querySelector('[data-schulte-reset]').hidden,
      promptHidden: document.querySelector('[data-prompt]').hidden,
      maskHidden: document.querySelector('[data-board-mask]').hidden,
      timeStat: val('[data-stat-time]'),
      progress: val('[data-stat-progress]'),
      disabled, cleared,
      records
    };
  })()`);
  const classicRec = classicDone.records?.schulte?.classic;
  const classicEffectiveNum = Math.round(parseFloat(classicDone.effective) * 1000);
  check('经典模式完成结算：1→25 清空、有效成绩 = 用时 + 1 秒、评级与本机最佳入库',
    classicDone.phase === 'done'
      && classicDone.resultVisible === true
      && parseFloat(classicDone.time) > 0.1
      && classicDone.errors === '1'
      && classicDone.rating === ratingForSchulte(parseFloat(classicDone.effective) * 1000)
      && classicDone.note.includes('NEW RECORD')
      && classicDone.primary === '再来一局' && classicDone.reset === '重置本局' && classicDone.resetHidden === false
      && classicDone.promptHidden === true
      && classicDone.maskHidden === true
      && classicDone.timeStat === classicDone.time
      && classicDone.progress === '25 / 25'
      && classicDone.disabled === true && classicDone.cleared === 25
      && classicRec?.plays === 1
      && classicRec?.bestErrors === 1
      && classicRec.bestTimeMs > 100
      && classicRec.bestEffectiveMs - classicRec.bestTimeMs >= 999 && classicRec.bestEffectiveMs - classicRec.bestTimeMs <= 1001
      && Math.abs(classicEffectiveNum - classicRec.bestEffectiveMs) <= 10
      && classicDone.best === formatSeconds(classicRec.bestEffectiveMs),
    JSON.stringify(classicDone));

  // 重置本局回到待开始
  await click('[data-schulte-reset]');
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'idle'`, 500);
  const classicReset = await js(`(() => ({
    phase: document.querySelector('[data-board]').dataset.phase,
    maskHidden: document.querySelector('[data-board-mask]').hidden,
    time: document.querySelector('[data-stat-time]').textContent.trim(),
    errors: document.querySelector('[data-stat-errors]').textContent.trim(),
    progress: document.querySelector('[data-stat-progress]').textContent.trim(),
    primary: document.querySelector('[data-schulte-primary]').textContent.trim(),
    resetHidden: document.querySelector('[data-schulte-reset]').hidden,
    resultHidden: document.querySelector('[data-schulte-result]').hidden
  }))()`);
  check('重置经典本局回到待开始并清空统计',
    classicReset.phase === 'idle' && classicReset.maskHidden === false
      && classicReset.time === '0.00 s' && classicReset.errors === '0' && classicReset.progress === '0 / 25'
      && classicReset.primary === '开始测试' && classicReset.resetHidden === true && classicReset.resultHidden === true,
    JSON.stringify(classicReset));

  // ---------- 6. 舒尔特异变模式 ----------
  await click('[data-schulte-mode="mutation"]');
  await waitFor(`document.querySelector('[data-schulte-mode="mutation"]').getAttribute('aria-pressed') === 'true'`, 500);
  const mutationIdle = await js(`(() => ({
    promptHidden: document.querySelector('[data-prompt]').hidden,
    maskHidden: document.querySelector('[data-board-mask]').hidden,
    label: document.querySelector('[data-progress-label]').textContent.trim(),
    rulesClassicHidden: document.querySelector('[data-rules-classic]').hidden,
    rulesMutationHidden: document.querySelector('[data-rules-mutation]').hidden,
    records: JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null')
  }))()`);
  check('切换异变待开始：随机指令隐藏、规则切换、记录模式持久化',
    mutationIdle.promptHidden === true
      && mutationIdle.maskHidden === false
      && mutationIdle.label.includes('MUTATION')
      && mutationIdle.rulesClassicHidden === true && mutationIdle.rulesMutationHidden === false
      && mutationIdle.records?.schulteMode === 'mutation',
    JSON.stringify(mutationIdle));

  await click('[data-schulte-primary]');
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 800);
  await sleep(60);
  const firstTarget = await js(`Number(document.querySelector('[data-prompt-num]').textContent.trim())`);
  const promptStart = await js(`(() => ({ hidden: document.querySelector('[data-prompt]').hidden, ask: document.querySelector('[data-prompt-ask]').textContent.trim(), num: document.querySelector('[data-prompt-num]').textContent.trim() }))()`);
  check('异变开始：顶部随机弹出未点数字指令',
    firstTarget >= 1 && firstTarget <= 25 && !promptStart.hidden && promptStart.ask === `在方格中找到并点击 ${firstTarget}`,
    JSON.stringify(promptStart));

  // 点错：指令不变、错点 +1
  const wrongMutation = await js(`(() => {
    const target = ${firstTarget};
    const wrong = [...document.querySelectorAll('.mod-reflex-cell')].find((cell) => Number(cell.dataset.cellValue) !== target);
    wrong.click();
    return {
      errors: document.querySelector('[data-stat-errors]').textContent.trim(),
      progress: document.querySelector('[data-stat-progress]').textContent.trim(),
      target: Number(document.querySelector('[data-prompt-num]').textContent.trim()),
      wrong: Number(wrong.dataset.cellValue),
      asked: document.querySelector('[data-prompt-ask]').textContent.trim(),
      wrongClass: wrong.classList.contains('is-wrong')
    };
  })()`);
  check('异变点错：错点 +1、抖动、指令保持不变',
    wrongMutation.errors === '1' && wrongMutation.progress === '0 / 25'
      && wrongMutation.target === firstTarget && wrongMutation.asked.includes(String(firstTarget))
      && wrongMutation.wrongClass === true,
    JSON.stringify(wrongMutation));

  // 点对目标：锁定变暗、刷出下一个随机未点数字
  const firstHit = await js(`(() => {
    const cell = document.querySelector('.mod-reflex-cell[data-cell-value="${firstTarget}"]');
    cell.click();
    return {
      cleared: cell.classList.contains('is-cleared'),
      disabled: cell.disabled,
      progress: document.querySelector('[data-stat-progress]').textContent.trim(),
      next: Number(document.querySelector('[data-prompt-num]').textContent.trim()),
      ask: document.querySelector('[data-prompt-ask]').textContent.trim(),
      filled: document.querySelector('[data-progress-fill]').style.width
    };
  })()`);
  check('异变点对：目标格锁定变暗、进度 +1 并立即刷出下一个不同随机数字',
    firstHit.cleared === true && firstHit.disabled === true
      && firstHit.progress === '1 / 25'
      && firstHit.next >= 1 && firstHit.next <= 25 && firstHit.next !== firstTarget
      && firstHit.ask === `在方格中找到并点击 ${firstHit.next}`
      && firstHit.filled === '4%',
    JSON.stringify(firstHit));

  // 连续点完剩余 24 个目标
  const mutationLoop = await js(`(() => {
    const root = document.querySelector('.mod-reflex-root');
    const seen = new Set();
    let steps = 0;
    while (steps < 30 && document.querySelector('[data-board]').dataset.phase === 'running') {
      const target = Number(document.querySelector('[data-prompt-num]').textContent.trim());
      const cell = root.querySelector('.mod-reflex-cell[data-cell-value="' + target + '"]');
      if (!cell || cell.disabled) break;
      seen.add(target);
      cell.click();
      steps += 1;
    }
    return { steps, unique: seen.size, phase: document.querySelector('[data-board]').dataset.phase };
  })()`);
  const mutationDone = await js(`(() => {
    const val = (sel) => document.querySelector(sel)?.textContent.trim() || '';
    const records = JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null');
    return {
      phase: document.querySelector('[data-board]').dataset.phase,
      resultVisible: !document.querySelector('[data-schulte-result]').hidden,
      time: val('[data-schulte-result-time]'),
      errors: val('[data-schulte-result-errors]'),
      effective: val('[data-schulte-result-effective]'),
      best: val('[data-schulte-result-best]'),
      rating: val('[data-schulte-rating]'),
      note: val('[data-schulte-result-note]'),
      promptHidden: document.querySelector('[data-prompt]').hidden,
      progress: val('[data-stat-progress]'),
      cleared: document.querySelectorAll('.mod-reflex-cell.is-cleared').length,
      records
    };
  })()`);
  const mutationRec = mutationDone.records?.schulte?.mutation;
  const classicRecAfter = mutationDone.records?.schulte?.classic;
  check('异变连续点完 25 个随机目标完成结算，经典/异变纪录完全分开',
    mutationLoop.steps === 24 && mutationLoop.unique === 24 && mutationLoop.phase === 'done'
      && mutationDone.resultVisible === true
      && mutationDone.phase === 'done'
      && mutationDone.errors === '1'
      && mutationDone.promptHidden === true
      && mutationDone.progress === '25 / 25'
      && mutationDone.cleared === 25
      && mutationDone.rating === ratingForSchulte(parseFloat(mutationDone.effective) * 1000)
      && mutationDone.note.includes('NEW RECORD')
      && mutationRec?.plays === 1 && mutationRec?.bestErrors === 1
      && mutationRec.bestTimeMs > 0
      && mutationRec.bestEffectiveMs - mutationRec.bestTimeMs >= 999 && mutationRec.bestEffectiveMs - mutationRec.bestTimeMs <= 1001
      && classicRecAfter?.plays === 1 && classicRecAfter.bestErrors === 1
      && classicRecAfter.bestEffectiveMs === classicRec.bestEffectiveMs,
    JSON.stringify({ mutationLoop, mutationDone, classicRec, classicRecAfter }));

  // ---------- 7. 确认弹窗与全局切游戏协议 ----------
  await click('[data-project="reaction"]');
  await waitFor(`!document.querySelector('[data-view="reaction"]').hidden`, 500);
  await click('[data-reaction-primary]');
  await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'waiting'`, 1200);
  await click('[data-project="schulte"]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === true`, 500);
  const projectDialog = await js(`(() => ({
    open: document.querySelector('.mod-reflex-dialog').open,
    title: document.querySelector('[data-dialog-title]').textContent.trim(),
    copy: document.querySelector('[data-dialog-copy]').textContent.trim(),
    state: document.querySelector('[data-stimulus]').dataset.state,
    primary: document.querySelector('[data-reaction-primary]').textContent.trim(),
    feedback: document.querySelector('[data-feedback-label]').textContent.trim()
  }))()`);
  check('测试中切换项目弹出确认并先暂停反应测试',
    projectDialog.open && projectDialog.title.includes('尚未结束') && projectDialog.copy.includes('放弃')
      && projectDialog.state === 'suspended'
      && projectDialog.primary === '已暂停'
      && projectDialog.feedback === '测试已暂停',
    JSON.stringify(projectDialog));
  await click('.mod-reflex-dialog [data-dialog-cancel]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === false`, 500);
  const resumedAfterCancel = await waitFor(`['waiting', 'go'].includes(document.querySelector('[data-stimulus]').dataset.state)`, 800);
  const stillReaction = await js(`(() => ({ viewHidden: document.querySelector('[data-view="reaction"]').hidden, exitHidden: document.querySelector('[data-reaction-exit]').hidden }))()`);
  check('取消切换：留在反应测试并恢复当前轮',
    resumedAfterCancel && stillReaction.viewHidden === false && stillReaction.exitHidden === false,
    JSON.stringify(stillReaction));
  await click('[data-project="schulte"]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === true`, 500);
  await click('.mod-reflex-dialog [data-dialog-confirm]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === false && !document.querySelector('[data-view="schulte"]').hidden`, 600);
  await click('[data-project="reaction"]');
  await waitFor(`!document.querySelector('[data-view="reaction"]').hidden`, 400);
  const afterProjectConfirm = await js(`(() => ({
    state: document.querySelector('[data-stimulus]').dataset.state,
    primary: document.querySelector('[data-reaction-primary]').textContent.trim(),
    resultHidden: document.querySelector('[data-reaction-result]').hidden,
    exitHidden: document.querySelector('[data-reaction-exit]').hidden
  }))()`);
  check('确认切换项目：放弃反应测试并重置为待开始',
    afterProjectConfirm.state === 'idle' && afterProjectConfirm.primary === '开始测试 · 5 轮'
      && afterProjectConfirm.resultHidden === true && afterProjectConfirm.exitHidden === true,
    JSON.stringify(afterProjectConfirm));

  // 舒尔特模式切换 / 重置确认
  await click('[data-project="schulte"]');
  await waitFor(`!document.querySelector('[data-view="schulte"]').hidden`, 400);
  await click('[data-schulte-mode="classic"]');
  await waitFor(`document.querySelector('[data-schulte-mode="classic"]').getAttribute('aria-pressed') === 'true'`, 400);
  await click('[data-schulte-primary]');
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 600);
  await sleep(80);
  await click('[data-schulte-mode="mutation"]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === true`, 500);
  const modeDialog = await js(`(() => ({
    title: document.querySelector('[data-dialog-title]').textContent.trim(),
    phase: document.querySelector('[data-board]').dataset.phase,
    maskHidden: document.querySelector('[data-board-mask]').hidden,
    maskText: document.querySelector('[data-board-mask-text]').textContent.trim()
  }))()`);
  check('舒尔特运行中切换模式弹窗并暂停牌桌',
    modeDialog.title.includes('舒尔特') && modeDialog.phase === 'paused'
      && modeDialog.maskHidden === false && modeDialog.maskText.includes('已暂停'),
    JSON.stringify(modeDialog));
  await click('.mod-reflex-dialog [data-dialog-cancel]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === false`, 500);
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 600);
  const resumedBoard = await js(`(() => ({ phase: document.querySelector('[data-board]').dataset.phase, maskHidden: document.querySelector('[data-board-mask]').hidden }))()`);
  check('取消切换模式：恢复运行且遮罩消失', resumedBoard.phase === 'running' && resumedBoard.maskHidden === true, JSON.stringify(resumedBoard));
  await click('[data-schulte-mode="mutation"]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === true`, 500);
  await click('.mod-reflex-dialog [data-dialog-confirm]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === false`, 500);
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'idle'`, 400);
  const switchedMode = await js(`(() => ({
    phase: document.querySelector('[data-board]').dataset.phase,
    mutationPressed: document.querySelector('[data-schulte-mode="mutation"]').getAttribute('aria-pressed'),
    primary: document.querySelector('[data-schulte-primary]').textContent.trim(),
    maskHidden: document.querySelector('[data-board-mask]').hidden,
    promptHidden: document.querySelector('[data-prompt]').hidden,
    progress: document.querySelector('[data-stat-progress]').textContent.trim()
  }))()`);
  check('确认切换异变模式：放弃本局并回到异变待开始',
    switchedMode.phase === 'idle' && switchedMode.mutationPressed === 'true'
      && switchedMode.primary === '开始测试' && switchedMode.maskHidden === false
      && switchedMode.promptHidden === true && switchedMode.progress === '0 / 25',
    JSON.stringify(switchedMode));

  await click('[data-schulte-primary]');
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 600);
  await sleep(80);
  const progressTarget = await js(`Number(document.querySelector('[data-prompt-num]').textContent.trim())`);
  await click(`.mod-reflex-cell[data-cell-value="${progressTarget}"]`);
  await waitFor(`document.querySelector('[data-stat-progress]').textContent.trim() === '1 / 25'`, 400);
  await click('[data-schulte-reset]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === true`, 500);
  const resetDialogOpen = await js(`document.querySelector('[data-dialog-title]').textContent.trim()`);
  await click('.mod-reflex-dialog [data-dialog-cancel]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === false`, 500);
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 600);
  const afterResetCancel = await js(`document.querySelector('[data-stat-progress]').textContent.trim()`);
  check('运行中重置需确认；取消后保持 1 / 25 与运行态',
    resetDialogOpen.includes('重置') && afterResetCancel === '1 / 25',
    JSON.stringify({ resetDialogOpen, afterResetCancel }));
  await click('[data-schulte-reset]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === true`, 500);
  await click('.mod-reflex-dialog [data-dialog-confirm]');
  await waitFor(`document.querySelector('.mod-reflex-dialog')?.open === false && document.querySelector('[data-board]').dataset.phase === 'idle'`, 600);
  const afterResetConfirm = await js(`(() => ({ phase: document.querySelector('[data-board]').dataset.phase, progress: document.querySelector('[data-stat-progress]').textContent.trim(), primary: document.querySelector('[data-schulte-primary]').textContent.trim() }))()`);
  check('确认重置本局：清空进度回待开始',
    afterResetConfirm.phase === 'idle' && afterResetConfirm.progress === '0 / 25' && afterResetConfirm.primary === '开始测试',
    JSON.stringify(afterResetConfirm));

  // 全局切换游戏确认：suspend / resume 协议
  await click('[data-project="reaction"]');
  await waitFor(`!document.querySelector('[data-view="reaction"]').hidden`, 400);
  await click('[data-reaction-primary]');
  await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'waiting'`, 1200);
  await click('a[data-game-switch="snake"]');
  await waitFor(`document.querySelector('#game-switch-confirm')?.open === true`, 800);
  const globalDialog = await js(`(() => ({
    open: document.querySelector('#game-switch-confirm').open,
    target: document.querySelector('#game-switch-confirm [data-game-confirm-target]').textContent.trim(),
    state: document.querySelector('[data-stimulus]').dataset.state,
    primary: document.querySelector('[data-reaction-primary]').textContent.trim()
  }))()`);
  check('游戏切换确认：react-lab 通过 suspend() 暂停当前轮供确认框展示',
    globalDialog.open && globalDialog.target === '霓虹贪吃蛇'
      && globalDialog.state === 'suspended' && globalDialog.primary === '已暂停',
    JSON.stringify(globalDialog));
  await click('#game-switch-confirm [data-game-confirm-cancel]');
  await waitFor(`document.querySelector('#game-switch-confirm')?.open === false`, 600);
  const globalResumed = await waitFor(`['waiting', 'go'].includes(document.querySelector('[data-stimulus]').dataset.state)`, 1000);
  const globalStillHere = await js(`location.hash === '#game/reflex-lab'`);
  check('取消切换游戏：resume() 恢复当前轮并留在实验室', globalResumed && globalStillHere);
  await click('a[data-game-switch="snake"]');
  await waitFor(`document.querySelector('#game-switch-confirm')?.open === true`, 800);
  await click('#game-switch-confirm [data-game-confirm-accept]');
  await waitFor(`location.hash === '#game/snake' && !document.querySelector('.mod-reflex-root')`, 2500);
  const switchedAway = await js(`(() => ({ hash: location.hash, title: document.querySelector('.detail-title')?.textContent.trim(), reflex: Boolean(document.querySelector('.mod-reflex-root')) }))()`);
  check('确认切换游戏：离开后模块清理，导航到霓虹贪吃蛇', switchedAway.hash === '#game/snake' && Boolean(switchedAway.title) && switchedAway.title.startsWith('霓虹贪吃蛇') && switchedAway.reflex === false, JSON.stringify(switchedAway));
  await t.goto('game/reflex-lab', 700);
  await mountReady();
  check('重新进入神经反应实验室可正常挂载且无残留状态', await js(`Boolean(document.querySelector('.mod-reflex-root')) && ['idle'].includes(document.querySelector('[data-stimulus]').dataset.state)`));

  // ---------- 8. 减弱动效 & 音效开关 ----------
  await t.setReducedMotion(true);
  await freshReflex();
  await waitFor(`document.querySelector('[data-project-indicator]')?.classList.contains('is-ready') === true`, 1500);
  const reduced = await js(`(() => {
    const ind = getComputedStyle(document.querySelector('[data-project-indicator]'));
    return { matches: matchMedia('(prefers-reduced-motion: reduce)').matches, transitionDuration: ind.transitionDuration };
  })()`);
  await click('[data-project="reaction"]');
  await waitFor(`!document.querySelector('[data-view="reaction"]').hidden`, 400);
  await click('[data-reaction-primary]');
  await waitFor(`document.querySelector('[data-stimulus]').dataset.state === 'waiting'`, 1200);
  const reducedGlow = await js(`(() => { const glow = getComputedStyle(document.querySelector('.mod-reflex-stimulus-glow')); return { animationName: glow.animationName, opacity: glow.opacity }; })()`);
  check('减弱动效：滑块即时落位、等待呼吸动画关闭',
    reduced.matches && parseFloat(reduced.transitionDuration) === 0 && reducedGlow.animationName === 'none' && Number(reducedGlow.opacity) >= 0.8,
    JSON.stringify({ reduced, reducedGlow }));
  await click('[data-reaction-exit]');
  await t.setReducedMotion(false);

  // 音效开关
  const soundBefore = await js(`(() => ({ pressed: document.querySelector('[data-sound]').getAttribute('aria-pressed'), label: document.querySelector('[data-sound-label]').textContent.trim(), records: JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null') }))()`);
  await click('[data-sound]');
  await sleep(40);
  const soundOff = await js(`(() => ({ pressed: document.querySelector('[data-sound]').getAttribute('aria-pressed'), label: document.querySelector('[data-sound-label]').textContent.trim(), aria: document.querySelector('[data-sound]').getAttribute('aria-label'), muted: document.querySelector('[data-sound]').classList.contains('is-muted'), records: JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null') }))()`);
  await click('[data-sound]');
  await sleep(40);
  const soundOn = await js(`(() => ({ pressed: document.querySelector('[data-sound]').getAttribute('aria-pressed'), label: document.querySelector('[data-sound-label]').textContent.trim(), records: JSON.parse(localStorage.getItem(${JSON.stringify(RECORDS_KEY)}) || 'null') }))()`);
  check('音效开关可切换静音并持久化到本地纪录',
    soundBefore.pressed === 'true' && soundBefore.label === '音效 开'
      && soundOff.pressed === 'false' && soundOff.label === '音效 关' && soundOff.muted === true && soundOff.aria === '开启游戏提示音' && soundOff.records.sound === false
      && soundOn.pressed === 'true' && soundOn.label === '音效 开' && soundOn.records.sound === true,
    JSON.stringify({ soundBefore, soundOff, soundOn }));

  // ---------- 9. 手机端一屏显 & 响应式矩阵 ----------
  const portraitMatrix = [
    [390, 844],
    [390, 722],
    [380, 682],
    [375, 667],
    [360, 640],
    [320, 568]
  ];
  for (const [w, h] of portraitMatrix) {
    await t.setViewport(w, h, { mobile: true });
    await freshReflex();
    await sleep(180);
    const reactionMetrics = await js(`(() => {
      const root = document.querySelector('.mod-reflex-root');
      const r = root.getBoundingClientRect();
      const header = document.querySelector('.site-header').getBoundingClientRect();
      const tab = document.querySelector('[data-project="reaction"]').getBoundingClientRect();
      const sound = document.querySelector('[data-sound]').getBoundingClientRect();
      const primary = document.querySelector('[data-reaction-primary]').getBoundingClientRect();
      return {
        innerW: innerWidth, innerH: innerHeight, scrollY,
        headerBottom: header.bottom,
        root: { top: r.top, bottom: r.bottom, h: r.height, left: r.left, right: r.right },
        aligned: r.top >= header.bottom - 0.5 && r.top <= header.bottom + 14,
        fits: r.bottom <= innerHeight + 0.5,
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        rootOverflow: root.scrollWidth > root.clientWidth + 1,
        tabH: tab.height, soundH: sound.height, primaryH: primary.height
      };
    })()`);
    check(`${w}×${h} 反应测试待开始：自动贴齐吸顶导航、一屏完整、无横向溢出、触控 ≥44px`,
      reactionMetrics.aligned && reactionMetrics.fits
        && !reactionMetrics.overflow && !reactionMetrics.rootOverflow
        && reactionMetrics.tabH >= 44 && reactionMetrics.soundH >= 44 && reactionMetrics.primaryH >= 44,
      JSON.stringify(reactionMetrics));

    await click('[data-project="schulte"]');
    await sleep(160);
    await click('[data-schulte-mode="mutation"]');
    await sleep(120);
    await click('[data-schulte-primary]');
    await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 800);
    await sleep(220);
    const mutationMetrics = await js(`(() => {
      const root = document.querySelector('.mod-reflex-root');
      const r = root.getBoundingClientRect();
      const header = document.querySelector('.site-header').getBoundingClientRect();
      const board = document.querySelector('[data-board]');
      const b = board.getBoundingClientRect();
      const cells = [...board.querySelectorAll('.mod-reflex-cell')];
      const rects = cells.map((c) => c.getBoundingClientRect());
      const prompt = document.querySelector('[data-prompt]').getBoundingClientRect();
      const primary = document.querySelector('[data-schulte-primary]').getBoundingClientRect();
      const reset = document.querySelector('[data-schulte-reset]').getBoundingClientRect();
      const sub = document.querySelector('[data-schulte-mode="mutation"]').getBoundingClientRect();
      return {
        innerW: innerWidth, innerH: innerHeight,
        phase: board.dataset.phase,
        promptHidden: document.querySelector('[data-prompt]').hidden,
        root: { top: r.top, bottom: r.bottom, h: r.height, left: r.left, right: r.right },
        aligned: r.top >= header.bottom - 0.5 && r.top <= header.bottom + 14,
        fits: r.bottom <= innerHeight + 0.5,
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        rootOverflow: root.scrollWidth > root.clientWidth + 1,
        board: { left: b.left, right: b.right, top: b.top, bottom: b.bottom, w: b.width, h: b.height },
        cellsInside: rects.every((x) => x.left >= b.left - 0.5 && x.right <= b.right + 0.5 && x.bottom <= b.bottom + 0.5),
        cellMin: Math.min(...rects.map((x) => Math.min(x.width, x.height))),
        promptInside: prompt.left >= r.left - 0.5 && prompt.right <= r.right + 0.5,
        subH: sub.height,
        primaryH: primary.height, resetH: reset.height,
        actionsInside: primary.bottom <= r.bottom + 0.5 && reset.right <= r.right + 0.5
      };
    })()`);
    check(`${w}×${h} 舒尔特异变运行：整块一屏完整、方格与按钮无溢出、目标指令可见、触控 ≥44px`,
      mutationMetrics.phase === 'running'
        && mutationMetrics.promptHidden === false
        && mutationMetrics.aligned && mutationMetrics.fits
        && !mutationMetrics.overflow && !mutationMetrics.rootOverflow
        && mutationMetrics.cellsInside && mutationMetrics.cellMin >= 44
        && mutationMetrics.subH >= 44
        && mutationMetrics.primaryH >= 44 && mutationMetrics.resetH >= 44
        && mutationMetrics.promptInside && mutationMetrics.actionsInside,
      JSON.stringify(mutationMetrics));
  }

  // 横屏 844×390
  await t.setViewport(844, 390, { mobile: true });
  await freshReflex();
  await sleep(180);
  const landscape = await js(`(() => {
    const root = document.querySelector('.mod-reflex-root');
    const r = root.getBoundingClientRect();
    const stimulus = document.querySelector('.mod-reflex-stimulus').getBoundingClientRect();
    const feedback = document.querySelector('[data-view="reaction"] [data-feedback]').getBoundingClientRect();
    const board = document.querySelector('[data-view="schulte"] [data-board]').getBoundingClientRect();
    return {
      innerW: innerWidth, innerH: innerHeight,
      root: { top: r.top, bottom: r.bottom, w: r.width, h: r.height },
      fits: r.bottom <= innerHeight + 1,
      stimulus: { left: stimulus.left, right: stimulus.right, h: stimulus.height },
      sideBySide: stimulus.right <= feedback.left + 1,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      rootOverflow: root.scrollWidth > root.clientWidth + 1
    };
  })()`);
  await click('[data-project="schulte"]');
  await sleep(160);
  await click('[data-schulte-mode="mutation"]');
  await sleep(120);
  await click('[data-schulte-primary]');
  await waitFor(`document.querySelector('[data-board]').dataset.phase === 'running'`, 800);
  await sleep(160);
  const landscapeSchulte = await js(`(() => {
    const root = document.querySelector('.mod-reflex-root');
    const r = root.getBoundingClientRect();
    const board = document.querySelector('[data-board]').getBoundingClientRect();
    const cells = [...document.querySelectorAll('.mod-reflex-cell')].map((c) => c.getBoundingClientRect());
    const prompt = document.querySelector('[data-prompt]').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      rootOverflow: root.scrollWidth > root.clientWidth + 1,
      fits: r.bottom <= innerHeight + 1,
      boardLeftOfPrompt: board.right <= prompt.left + 1,
      cellsInside: cells.every((x) => x.left >= board.left - 0.5 && x.right <= board.right + 0.5),
      cellMin: Math.min(...cells.map((x) => Math.min(x.width, x.height))),
      promptHidden: document.querySelector('[data-prompt]').hidden,
      board: { w: board.width, h: board.height },
      root: { w: r.width, right: r.right }
    };
  })()`);
  check('844×390 横屏：左右双列一屏完整（面板 / 方格 + 右侧控件）、无横向溢出、异变方格完整可操作',
    landscape.fits && landscape.stimulus.h >= 200 && landscape.sideBySide
      && !landscape.overflow && !landscape.rootOverflow
      && landscapeSchulte.fits && landscapeSchulte.boardLeftOfPrompt
      && !landscapeSchulte.overflow && !landscapeSchulte.rootOverflow
      && landscapeSchulte.promptHidden === false
      && landscapeSchulte.cellsInside && landscapeSchulte.cellMin >= 44,
    JSON.stringify({ landscape, landscapeSchulte }));

  code = t.finish();
} catch (error) {
  console.error('TEST ERROR:', error);
  code = 1;
} finally {
  await t.close();
}
process.exit(code);