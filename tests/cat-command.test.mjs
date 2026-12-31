/**
 * 猫令如山（CAT_COMMAND.EXE）回归：
 * - 静态契约：第 7 款游戏元数据、注册、封面、9 夜关卡与评测函数；
 * - 音效表：七种指令、猫 / 鼠动作与哈气等 cue 完整；
 * - 桌面 1280：首页关卡卡、双栏对局、七种指令音效、暂停恢复；
 * - 完整通关：丢铃铛球把老鼠吓呆 → 指向扑击 → 结算 3 星 → 解锁下一夜 → 本地记录；
 * - 手机 390×844 / 380×682 / 320×568 一屏与 844×390 横屏无横向溢出；
 * - 减弱动效、音效开关持久化、运行期零报错。
 * 运行：node tests/cat-command.test.mjs [--chrome <path>] [--shots <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite } from './helpers/browser.mjs';
import {
  LEVELS,
  MICE_TYPES,
  RECORDS_KEY,
  computeStars,
  formatTime,
  normalizeRecords,
  levelById
} from '../modules/games/cat-command.js';
import { CUE_NAMES } from '../modules/games/cat-command-audio.js';
import { GAMES, TOOLS } from '../data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'cat-command' });
let code = 1;

try {
  const { js, sleep, waitFor, check } = t;

  const snap = () => js(`(() => {
    const root = document.querySelector('.mod-catcmd-root');
    return root?.__catCommand?.snapshot?.() || null;
  })()`);

  const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);

  const pressCanvas = (nx, ny) => js(`(() => {
    const c = document.querySelector('.mod-catcmd-canvas');
    const r = c.getBoundingClientRect();
    const clientX = r.left + r.width * ${nx};
    const clientY = r.top + r.height * ${ny};
    c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX, clientY, pointerId: 1, pointerType: 'mouse', button: 0 }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX, clientY, pointerId: 1, pointerType: 'mouse', button: 0 }));
    return { clientX, clientY, rect: { left: r.left, top: r.top, width: r.width, height: r.height } };
  })()`);

  const dragCanvas = (fromX, fromY, toX, toY) => js(`(() => {
    const c = document.querySelector('.mod-catcmd-canvas');
    const r = c.getBoundingClientRect();
    const p = (nx, ny) => ({ clientX: r.left + r.width * nx, clientY: r.top + r.height * ny });
    const a = p(${fromX}, ${fromY});
    const b = p(${toX}, ${toY});
    c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, ...a, pointerId: 2, pointerType: 'mouse', button: 0 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, ...b, pointerId: 2, pointerType: 'mouse' }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, ...b, pointerId: 2, pointerType: 'mouse', button: 0 }));
    return true;
  })()`);

  const measureLayout = () => js(`(() => {
    const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top:+b.top.toFixed(1), bottom:+b.bottom.toFixed(1), left:+b.left.toFixed(1), right:+b.right.toFixed(1), w:+b.width.toFixed(1), h:+b.height.toFixed(1) }; };
    const root = document.querySelector('.mod-catcmd-root');
    const dockButtons = [...document.querySelectorAll('.mod-catcmd-dock__row button')].map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent.replace(/\\s+/g, ''), w: +r.width.toFixed(1), h: +r.height.toFixed(1), visible: r.width > 0 && getComputedStyle(b).display !== 'none' }; });
    return {
      vw: innerWidth, vh: innerHeight,
      scrollW: document.documentElement.scrollWidth,
      root: rect('.mod-catcmd-root'),
      play: rect('.mod-catcmd-play'),
      stage: rect('.mod-catcmd-stage'),
      hud: rect('.mod-catcmd-hud'),
      dock: rect('.mod-catcmd-dock'),
      console: rect('.mod-catcmd-console'),
      status: rect('.mod-catcmd-status'),
      log: rect('.mod-catcmd-log'),
      header: rect('.site-header'),
      layoutDisplay: getComputedStyle(document.querySelector('.mod-catcmd-layout')).display,
      layoutColumns: getComputedStyle(document.querySelector('.mod-catcmd-layout')).gridTemplateColumns,
      dockButtons,
      homeLevels: document.querySelectorAll('.mod-catcmd-level').length,
      lockedLevels: document.querySelectorAll('.mod-catcmd-level.is-locked').length
    };
  })()`);

  /* ========================================================================
     1. 静态契约与纯函数
     ======================================================================== */
  const game = GAMES.find((item) => item.id === 'cat-command');
  check('GAMES 收录第七款游戏 cat-command，order 连续且总数与最大序号一致',
    GAMES.length === Math.max(...GAMES.map((item) => item.order)) && Boolean(game) && game.order === 7,
    JSON.stringify({ count: GAMES.length, game: game?.id, order: game?.order }));

  check('cat-command 元数据完整：标题、可玩状态、第 7 位、封面与标签',
    Boolean(game)
      && game.title === '猫令如山'
      && game.status === 'available'
      && game.featured === true
      && game.order === 7
      && game.accent === '#ffb052'
      && typeof game.summary === 'string' && game.summary.includes('大橘') && game.summary.includes('九夜')
      && Array.isArray(game.tags) && game.tags.includes('轻策略') && game.tags.includes('猫咪互动')
      && game.cover === 'assets/covers/cat-command.svg'
      && game.coverAlt.includes('猫令如山'),
    JSON.stringify(game));

  const moduleSource = fs.readFileSync(path.join(ROOT, 'modules/games/cat-command.js'), 'utf8');
  check('cat-command 模块导出 id/title/status 与 data.js 一致，JS/CSS/封面齐全',
    moduleSource.includes("export const id = 'cat-command'")
      && moduleSource.includes("export const title = '猫令如山'")
      && moduleSource.includes("export const status = 'available'")
      && fs.existsSync(path.join(ROOT, 'modules/games/cat-command.js'))
      && fs.existsSync(path.join(ROOT, 'modules/games/cat-command.css'))
      && fs.existsSync(path.join(ROOT, 'modules/games/cat-command-audio.js'))
      && fs.existsSync(path.join(ROOT, 'modules/games/cat-command-render.js'))
      && fs.existsSync(path.join(ROOT, 'assets/covers/cat-command.svg'))
      && /viewBox="0 0 400 225"/.test(fs.readFileSync(path.join(ROOT, 'assets/covers/cat-command.svg'), 'utf8')),
    JSON.stringify({ cover: game?.cover }));

  const renderSource = fs.readFileSync(path.join(ROOT, 'modules/games/cat-command-render.js'), 'utf8');
  const saveCount = (renderSource.match(/c\.save\(\)/g) || []).length;
  const restoreCount = (renderSource.match(/c\.restore\(\)/g) || []).length;
  const orderCat = renderSource.indexOf('drawCat(ctx, model.cat, model)');
  const orderMice = renderSource.indexOf('sortedMice.forEach((mouse) => drawMouse(ctx, mouse, model))');
  const orderLabels = renderSource.indexOf('drawLabels(ctx, model);');
  const orderHoleHint = renderSource.indexOf('drawHoleHint(ctx, model);');
  const hintFnAt = renderSource.indexOf('function drawTargetingHints');
  const holeHintFnAt = renderSource.indexOf('function drawHoleHint');
  const targetingBlock = renderSource.slice(hintFnAt, holeHintFnAt);
  check('渲染变换配平与层级：c.save/restore 数量一致、道具→猫→老鼠→标签→鼠洞气泡固定顺序',
    saveCount === restoreCount && saveCount >= 35
      && orderCat > 0 && orderMice > orderCat && orderLabels > orderMice && orderHoleHint > orderLabels
      && holeHintFnAt > hintFnAt && !targetingBlock.includes('鼠洞 · 点这里埋伏')
      && renderSource.includes('`紧张 ${Math.round(tensionValue)}%`'),
    JSON.stringify({ saveCount, restoreCount, order: [orderCat, orderMice, orderLabels, orderHoleHint] }));

  check('第二轮调优数值：三型老鼠降速约 20%、四至九夜时限放宽、逃跑前摇 0.42s',
    MICE_TYPES.thief.walk <= 0.115 && MICE_TYPES.thief.flee <= 0.20
      && MICE_TYPES.squeaker.walk <= 0.13 && MICE_TYPES.squeaker.flee <= 0.215
      && MICE_TYPES.bruiser.walk <= 0.10 && MICE_TYPES.bruiser.flee <= 0.17
      && LEVELS[3].timeLimit === 95 && LEVELS[4].timeLimit === 100 && LEVELS[5].timeLimit === 105
      && LEVELS[6].timeLimit === 115 && LEVELS[7].timeLimit === 120 && LEVELS[8].timeLimit === 130
      && moduleSource.includes('mouse.timer = 0.42')
      && moduleSource.includes('timer: 0.65')
      && moduleSource.includes('mouse.timer = 1.6'),
    JSON.stringify({ mice: MICE_TYPES, limits: LEVELS.map((l) => l.timeLimit) }));

  check('站点注册：app.js 的 GAME_MODULES / MODULE_STYLES 均包含 cat-command，桌面切换条上限 ≥ 8',
    /'cat-command':\s*\(\)\s*=>\s*import\('\.\/modules\/games\/cat-command\.js'\)/.test(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'))
      && /'cat-command':\s*'modules\/games\/cat-command\.css'/.test(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'))
      && /GAME_SWITCH_WIDE_LIMIT\s*=\s*10/.test(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8')));

  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('首页与工具箱口径同步：10 款游戏 / 7 件工具、10 GAMES、猫令如山与糖豆玩具枪、霓虹钓手、赛博垃圾桶、雨窗解压、建造日志含第十款记录',
    TOOLS.length === 7
      && indexHtml.includes('10 GAMES')
      && indexHtml.includes('十款：')
      && indexHtml.includes('七件工具')
      && indexHtml.includes('雨窗解压')
      && indexHtml.includes('猫令如山')
      && indexHtml.includes('糖豆玩具枪')
      && indexHtml.includes('霓虹钓手')
      && indexHtml.includes('赛博垃圾桶')
      && indexHtml.includes('第十款小游戏「赛博垃圾桶」上线')
      && indexHtml.includes('第九款小游戏「霓虹钓手」上线')
      && indexHtml.includes('第八款小游戏「糖豆玩具枪」上线')
      && indexHtml.includes('第七款小游戏「猫令如山」上线'));

  check('关卡表：9 夜顺序编号完整、每关老鼠配置与目标合法、三种老鼠类型齐全',
    LEVELS.length === 9
      && LEVELS.every((level, index) => level.id === `cat-0${index + 1}` && level.index === undefined && level.target >= 1 && level.mice.length >= level.target && level.timeLimit >= 60 && level.treats >= 2)
      && LEVELS.every((level) => level.mice.every((entry) => MICE_TYPES[entry.type] && entry.at > 0))
      && new Set(LEVELS.map((level) => level.id)).size === 9
      && Boolean(levelById('cat-09')) && levelById('cat-09').target === 5
      && Object.keys(MICE_TYPES).length === 3
      && MICE_TYPES.bruiser.bites === 2 && MICE_TYPES.squeaker.callEvery > 0,
    JSON.stringify(LEVELS.map((level) => [level.id, level.target, level.mice.length, level.maxLoss])));

  check('纯函数：computeStars 三星 / 两星 / 一星、formatTime、normalizeRecords 容错与夹取',
    computeStars({ foodLost: 0, timeLeft: 30, timeLimit: 60, affinity: 60 }) === 3
      && computeStars({ foodLost: 0, timeLeft: 5, timeLimit: 60, affinity: 40 }) === 2
      && computeStars({ foodLost: 1, timeLeft: 40, timeLimit: 60, affinity: 40 }) === 1
      && formatTime(0) === '00:00' && formatTime(61) === '01:01'
      && normalizeRecords(null).unlocked === 1 && normalizeRecords({ sound: false, unlocked: 99, best: { 'cat-01': { stars: 9, bestLeft: 12.34, plays: 2 } } }).unlocked === 9
      && normalizeRecords({ sound: false, unlocked: 2, best: { 'cat-01': { stars: 9, bestLeft: 12.34, plays: 2 } } }).best['cat-01'].stars === 3);

  const requiredCues = ['commandScold', 'commandCheer', 'commandReward', 'pickUp', 'putDown', 'commandPoint', 'throw', 'throwLand', 'patCup', 'patBowl', 'patToy', 'patBox', 'patFloor', 'catHiss', 'catResist', 'catAlert', 'catSniff', 'catPlay', 'catSuccess', 'catFear', 'catFail', 'catEat', 'catPurr', 'mouseTense', 'mouseFlee', 'mouseFreeze', 'mouseCounter', 'mouseCall', 'mouseCatch', 'win', 'lose'];
  check('音效表覆盖人 / 猫 / 老鼠与流程全部关键动作 cue（含 catHiss 哈气）',
    requiredCues.every((cue) => CUE_NAMES.includes(cue)) && CUE_NAMES.length >= 35,
    JSON.stringify({ count: CUE_NAMES.length, missing: requiredCues.filter((cue) => !CUE_NAMES.includes(cue)) }));

  /* ========================================================================
     2. 桌面 1280：首页、双栏对局、七种指令与音效
     ======================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 450);
  await js('localStorage.clear()');
  await t.goto('game/cat-command', 700);
  await waitFor(`Boolean(document.querySelector('.mod-catcmd-root')?.__catCommand)`, 7000);
  await waitFor(`(() => { const img = document.querySelector('.mod-catcmd-hero__art img'); return Boolean(img && img.complete && img.naturalWidth === 400); })()`, 6000);
  await sleep(300);

  const homeInfo = await js(`(() => {
    const img = document.querySelector('.mod-catcmd-hero__art img');
    const levels = [...document.querySelectorAll('.mod-catcmd-level')].map((b) => ({ name: b.querySelector('.mod-catcmd-level__name')?.textContent.trim(), locked: b.disabled, stars: b.querySelectorAll('.mod-catcmd-star.is-on').length }));
    return {
      levels,
      startText: document.querySelector('[data-start]').textContent.trim(),
      progress: document.querySelector('[data-progress-copy]').textContent.trim(),
      imgComplete: Boolean(img && img.complete && img.naturalWidth === 400 && img.naturalHeight === 225),
      heroTitle: document.querySelector('.mod-catcmd-hero__title')?.textContent.trim(),
      guideItems: document.querySelectorAll('.mod-catcmd-guide__list li').length,
      switchCount: document.querySelectorAll('.detail-game-switch__item[data-game-switch]').length
    };
  })()`);
  check('1280 首页：9 夜关卡卡、08 张初始锁定、第 1 夜为推荐、开始按钮与封面正常加载（切换条 10 项）',
    homeInfo.levels.length === 9
      && homeInfo.levels.filter((l) => l.locked).length === 8
      && homeInfo.levels[0].name === '第一只小贼' && !homeInfo.levels[0].locked
      && homeInfo.startText.includes('第 1 夜') && homeInfo.progress.includes('0 / 9')
      && homeInfo.imgComplete && homeInfo.heroTitle === '今晚，听猫的。'
      && homeInfo.guideItems === 3 && homeInfo.switchCount === GAMES.length,
    JSON.stringify(homeInfo));
  await t.shot('cat-command-desktop-home.png');

  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(120);
  const desktopLayout = await measureLayout();
  check('1280 对局：左舞台右指挥台双栏、HUD 五项、7 个指令按钮可见、无横向溢出',
    desktopLayout.layoutDisplay === 'grid'
      && desktopLayout.layoutColumns.split(' ').length === 2
      && desktopLayout.stage.w > 640 && desktopLayout.stage.h >= 500
      && desktopLayout.console.left > desktopLayout.stage.right + 10
      && desktopLayout.dockButtons.length === 7 && desktopLayout.dockButtons.every((b) => b.visible)
      && desktopLayout.status.h > 40 && desktopLayout.log.h > 60
      && desktopLayout.scrollW <= desktopLayout.vw + 1,
    JSON.stringify(desktopLayout));

  // 指责 → 立即 commandScold，延迟 150ms 哈气；默契 70 → 60
  await click('[data-command="scold"]');
  await sleep(30);
  const scoldNow = await snap();
  await sleep(220);
  const scoldAfter = await snap();
  check('指责：播放 commandScold，随后触发 catHiss 哈气，大橘动作 hiss，默契 -10 且指令锁定',
    scoldNow.lastSound === 'commandScold'
      && scoldAfter.lastSound === 'catHiss'
      && scoldAfter.cat.action === 'hiss' && scoldAfter.cat.commandLock > 0
      && scoldAfter.affinity === 60 && scoldNow.affinity === 60,
    JSON.stringify({ now: scoldNow.lastSound, after: scoldAfter.lastSound, cat: scoldAfter.cat, aff: scoldAfter.affinity }));

  // 鼓励两次：+8 与连续递减 +4；音效 commandCheer
  await click('[data-command="cheer"]');
  const cheer1 = await snap();
  await sleep(80);
  await click('[data-command="cheer"]');
  const cheer2 = await snap();
  check('鼓励：播放 commandCheer，默契 +8，1.5 秒内连续鼓励递减为 +4，并缓解闹别扭锁定',
    cheer1.lastSound === 'commandCheer' && cheer1.affinity === 68
      && cheer2.lastSound === 'commandCheer' && cheer2.affinity === 72
      && cheer2.cat.commandLock < cheer1.cat.commandLock,
    JSON.stringify({ cheer1: [cheer1.lastSound, cheer1.affinity, cheer1.cat.commandLock], cheer2: [cheer2.lastSound, cheer2.affinity, cheer2.cat.commandLock] }));

  // 奖励：消耗小鱼干、大橘吃小鱼干、延迟 catEat
  const treatBefore = cheer2.treats;
  await click('[data-command="reward"]');
  await sleep(40);
  const rewardNow = await snap();
  await sleep(450);
  const rewardAfter = await snap();
  check('奖励：消耗 1 条小鱼干，播放 commandReward → catEat，大橘进食，默契 +14 且清空锁定',
    rewardNow.lastSound === 'commandReward' && rewardAfter.lastSound === 'catEat'
      && rewardAfter.treats === treatBefore - 1 && rewardAfter.affinity === 86
      && rewardAfter.cat.action === 'eat' && rewardAfter.cat.commandLock === 0,
    JSON.stringify({ now: rewardNow.lastSound, after: rewardAfter.lastSound, treats: rewardAfter.treats, aff: rewardAfter.affinity, cat: rewardAfter.cat }));

  // 等第一只小贼出洞
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().mice.some((m) => m.state === 'walk' || m.state === 'forage' || m.state === 'tense')`, 5000, 80);
  const spawned = await snap();
  const mouse0 = spawned.mice[0];
  check('第 1 夜首只小贼鼠按时出洞并开始走向奶酪区',
    Boolean(mouse0) && mouse0.type === 'thief' && ['walk', 'forage', 'tense'].includes(mouse0.state),
    JSON.stringify(mouse0));

  // 指向鼠标 → 大橘潜行
  await pressCanvas(mouse0.x, mouse0.y);
  await sleep(70);
  const pointSnap = await snap();
  check('指向老鼠：目标锁定、大橘进入 stalk 潜行状态、日志记录指向',
    pointSnap.mode === 'point' && pointSnap.cat.action === 'stalk'
      && pointSnap.logs.some((line) => line.includes('指向小贼鼠'))
      && ['commandPoint', 'catAlert'].includes(pointSnap.lastSound),
    JSON.stringify({ cat: pointSnap.cat, sound: pointSnap.lastSound, logs: pointSnap.logs }));

  // 拍马克杯 → patCup 音效；再拍老鼠脚边地板 → 附近老鼠紧张值上升
  const beforePat = await snap();
  const patMouse = beforePat.mice[0];
  const cup = beforePat.props.cup;
  const tensionBeforePat = patMouse?.tension ?? 0;
  await click('[data-command="pat"]');
  await pressCanvas(cup.x, cup.y);
  await sleep(60);
  const patSnap = await snap();
  const floorPatMouse = patSnap.mice[0];
  await pressCanvas(floorPatMouse ? floorPatMouse.x : 0.3, floorPatMouse ? floorPatMouse.y : 0.8);
  await sleep(70);
  const patFloorSnap = await snap();
  check('拍物：拍马克杯播放 patCup 并记录日志；再拍地板附近让老鼠更紧张或进入紧张 / 呆住',
    patSnap.lastSound === 'patCup'
      && patSnap.logs.some((line) => line.includes('拍了拍马克杯'))
      && patFloorSnap.logs.some((line) => line.includes('拍了拍地板'))
      && (!patFloorSnap.mice[0] || patFloorSnap.mice[0].tension > tensionBeforePat || ['tense', 'freeze'].includes(patFloorSnap.mice[0].state)),
    JSON.stringify({ cupSound: patSnap.lastSound, before: tensionBeforePat, after: patFloorSnap.mice[0], floorSound: patFloorSnap.lastSound, logs: patFloorSnap.logs.slice(0, 3) }));

  // 丢物 → throw 立即音效，落地后投掷物清空并产生响声
  await click('[data-command="throw"]');
  const throwMouse = (await snap()).mice[0];
  await pressCanvas(throwMouse ? throwMouse.x : 0.5, throwMouse ? throwMouse.y : 0.72);
  await sleep(40);
  const throwNow = await snap();
  await sleep(560);
  const throwAfter = await snap();
  check('丢物：立即播放 throw，铃铛球落地后播放 throwLand 或老鼠紧张音，老鼠紧张值显著上升',
    throwNow.lastSound === 'throw' && throwNow.mode === 'throw'
      && ['throwLand', 'mouseTense', 'mouseFreeze'].includes(throwAfter.lastSound)
      && (!throwAfter.mice[0] || ['tense', 'freeze'].includes(throwAfter.mice[0].state) || throwAfter.mice[0].tension >= 30),
    JSON.stringify({ now: throwNow.lastSound, after: throwAfter.lastSound, mouse: throwAfter.mice[0] }));

  // 抱猫过去：切换到 carry 拖拽大橘，落地 putDown 并回到 point 模式
  await click('[data-command="carry"]');
  const carryMode = await snap();
  const catNow = (await snap()).cat;
  await dragCanvas(catNow.x, catNow.y, 0.62, 0.78);
  await sleep(80);
  const carried = await snap();
  check('抱猫过去：按住拖动大橘到新位置松手，播放 putDown，猫已落地且自动回到指向模式',
    carryMode.mode === 'carry' && carried.lastSound === 'putDown'
      && carried.cat.carried === false && carried.mode === 'point'
      && Math.abs(carried.cat.x - 0.62) < 0.06 && Math.abs(carried.cat.y - 0.78) < 0.06,
    JSON.stringify({ modeBefore: carryMode.mode, after: carried.cat, sound: carried.lastSound, modeAfter: carried.mode }));

  // 暂停与继续
  await click('[data-back-levels]');
  await sleep(80);
  const paused = await snap();
  await click('[data-pause-resume]');
  await sleep(120);
  const resumed = await snap();
  check('暂停与继续：返回关卡先弹出暂停层停表，继续后恢复对局',
    paused.pauseOpen === true && paused.paused === true && paused.phase === 'playing'
      && resumed.pauseOpen === false && resumed.paused === false && resumed.phase === 'playing'
      && resumed.elapsed - paused.elapsed < 5,
    JSON.stringify({ paused: [paused.pauseOpen, paused.paused, paused.elapsed], resumed: [resumed.pauseOpen, resumed.paused, resumed.elapsed] }));

  /* ========================================================================
     3. 完整通关：丢 3 次铃铛球吓呆 → 指向扑击 → 3 星结算与解锁
     ======================================================================== */
  await click('[data-back-levels]');
  await sleep(80);
  await click('[data-pause-quit]');
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().view === 'home'`, 2500);
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().phase === 'playing'`, 3000);
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().mice.length === 1`, 5000, 80);

  await click('[data-command="throw"]');
  for (let i = 0; i < 3; i += 1) {
    const s = await snap();
    const m = s.mice[0];
    if (!m) break;
    await pressCanvas(m.x, m.y);
    await sleep(120);
    if (i < 2) await sleep(780);
  }
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().mice.some((m) => m.state === 'freeze')`, 2500, 50);
  const frozen = await snap();
  check('响声连锁：丢铃铛球让紧张值累积到 100，老鼠进入 freeze 呆住状态',
    frozen.mice[0]?.state === 'freeze' && frozen.mice[0].tension === 100,
    JSON.stringify(frozen.mice[0]));

  await click('[data-command="point"]');
  const frozenMouse = frozen.mice[0];
  await pressCanvas(frozenMouse.x, frozenMouse.y);
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().resultOpen === true`, 5000, 80);
  const won = await snap();
  await sleep(120);
  const resultDom = await js(`(() => ({
    title: document.querySelector('[data-result-title]').textContent.trim(),
    stars: document.querySelectorAll('[data-result-stars] .mod-catcmd-star.is-on').length,
    nextHidden: document.querySelector('[data-result-next]').hidden,
    catches: document.querySelector('[data-result-catches]').textContent.trim(),
    stored: JSON.parse(localStorage.getItem('${RECORDS_KEY}') || 'null')
  }))()`);
  check('通关结算：吓呆后指向必抓，3 星结算并写入本地最佳纪录、解锁第 2 夜',
    won.phase === 'won' && won.catches === 1 && won.resultOpen === true && won.resultOutcome === 'won'
      && won.resultStars === 3 && won.foodLost === 0 && won.unlocked === 2
      && resultDom.stars === 3 && resultDom.nextHidden === false
      && resultDom.catches === '1 / 1'
      && resultDom.stored?.best?.['cat-01']?.stars === 3 && resultDom.stored?.unlocked === 2,
    JSON.stringify({ won: { phase: won.phase, catches: won.catches, stars: won.resultStars, aff: won.affinity, time: won.timeLeft, sound: won.lastSound }, resultDom }));
  await t.shot('cat-command-desktop-win.png');

  // 下一关与音效开关持久化
  await click('[data-result-next]');
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().levelId === 'cat-02' && document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(160);
  const nextSnap = await snap();
  await click('[data-sound]');
  await sleep(60);
  const muted = await snap();
  await t.goto('portals', 350);
  await t.goto('game/cat-command', 650);
  await waitFor(`Boolean(document.querySelector('.mod-catcmd-root')?.__catCommand)`, 6000);
  await sleep(150);
  const reopened = await js(`(() => ({
    sound: JSON.parse(localStorage.getItem('${RECORDS_KEY}') || 'null')?.sound,
    soundLabel: document.querySelector('[data-sound-label]')?.textContent.trim(),
    pressed: document.querySelector('[data-sound]')?.getAttribute('aria-pressed'),
    unlockedCards: [...document.querySelectorAll('.mod-catcmd-level')].filter((b) => !b.disabled).length,
    firstStars: document.querySelectorAll('.mod-catcmd-level[data-index="0"] .mod-catcmd-star.is-on').length
  }))()`);
  await click('[data-sound]');
  check('下一关与持久化：进入第 2 夜；静音状态刷新后保留；第 2 夜已解锁且首页显示第 1 夜 3 星',
    nextSnap.levelId === 'cat-02' && nextSnap.phase === 'playing'
      && muted.soundOn === false && muted.lastSound !== 'uiTap'
      && reopened.sound === false && reopened.pressed === 'false' && reopened.soundLabel.includes('关')
      && reopened.unlockedCards === 2 && reopened.firstStars === 3,
    JSON.stringify({ next: nextSnap.levelId, muted: [muted.soundOn, muted.lastSound], reopened }));

  /* ========================================================================
     3.5 第二轮修复：出洞提示 / 鼠洞悬停 / 逃跑前摇与扑击锁定
     ======================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 350);
  await js('localStorage.clear()');
  await t.goto('game/cat-command', 700);
  await waitFor(`Boolean(document.querySelector('.mod-catcmd-root')?.__catCommand)`, 7000);
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().phase === 'playing'`, 3000);
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().mice.length === 1`, 5000, 40);
  const enterSnap = await snap();
  const enterMouse = enterSnap.mice[0];
  const enterHover = await js(`(() => {
    const root = document.querySelector('.mod-catcmd-root');
    const s = root.__catCommand.snapshot();
    const c = document.querySelector('.mod-catcmd-canvas');
    const r = c.getBoundingClientRect();
    const hole = s.props.hole;
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width * hole.x, clientY: r.top + r.height * hole.y, pointerId: 9, pointerType: 'mouse' }));
    return root.__catCommand.snapshot().hoverProp;
  })()`);
  check('出洞：老鼠以 0.65s 探头钻出、播放出洞吱叫、洞口冒出 ! 提醒；指向鼠洞有悬停反馈',
    enterMouse?.state === 'enter' && enterMouse.timer > 0 && enterMouse.timer <= 0.65
      && enterSnap.holeAlert > 0.5 && enterSnap.lastSound === 'mouseSqueak'
      && enterHover === 'hole',
    JSON.stringify({ mouse: enterMouse, holeAlert: enterSnap.holeAlert, sound: enterSnap.lastSound, hover: enterHover }));

  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().mice.some((m) => m.state === 'startle')`, 16000, 20);
  const startleSnap = await snap();
  const startleMouse = startleSnap.mice[0];
  await pressCanvas(startleMouse.x, startleMouse.y);
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().resultOpen === true`, 5000, 60);
  const startleWon = await snap();
  check('逃跑前摇与扑击锁定：偷到奶酪先 startle 0.42s 再逃，起跳锁定后落地必中',
    startleMouse?.state === 'startle' && startleMouse.hasFood === true && startleMouse.timer <= 0.42
      && startleSnap.logs.some((line) => line.includes('叼起奶酪，愣住了'))
      && startleWon.phase === 'won' && startleWon.catches === 1 && startleWon.resultOutcome === 'won',
    JSON.stringify({ mouse: startleMouse, sound: startleSnap.lastSound, won: { phase: startleWon.phase, catches: startleWon.catches, sound: startleWon.lastSound } }));

  /* ========================================================================
     4. 手机 390 / 380 / 320 一屏与 844×390 横屏
     ======================================================================== */
  await js('localStorage.clear()');
  const mobileCases = [
    [390, 844, '390×844'],
    [380, 682, '380×682'],
    [320, 568, '320×568']
  ];
  for (const [w, h, label] of mobileCases) {
    await t.setViewport(w, h, { mobile: true, touch: true, dpr: 2 });
    await t.goto('game/cat-command', 850);
    await waitFor(`Boolean(document.querySelector('.mod-catcmd-root')?.__catCommand)`, 6000);
    await sleep(260);
    const homeM = await measureLayout();
    const homeOk = homeM.scrollW <= w + 1 && homeM.homeLevels === 9 && homeM.lockedLevels === 8;
    await click('[data-start]');
    await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().phase === 'playing'`, 3000);
    await sleep(260);
    const playM = await measureLayout();
    const fits = playM.play.top >= playM.header.bottom - 4
      && playM.play.bottom <= h + 1
      && playM.stage.h >= 190
      && playM.dock.bottom <= h + 1
      && playM.dockButtons.length === 7
      && playM.dockButtons.every((b) => b.visible && b.w >= 44 && b.h >= 44)
      && playM.scrollW <= w + 1;
    check(`${label} 手机竖屏：首页网格无横向溢出，对局整块收进一屏（标题 + HUD + 舞台 + 双排指令坞），按钮 ≥44px`,
      homeOk && fits,
      JSON.stringify({ home: [homeM.scrollW, homeM.vw, homeM.homeLevels, homeM.lockedLevels], play: playM.play, stage: playM.stage, dock: playM.dock, buttons: playM.dockButtons.map((b) => [b.w, b.h]), vh: h, scrollW: playM.scrollW }));
    if (w === 390) {
      await sleep(1500);
      await t.shot('cat-command-mobile-390.png');
    }
    if (w === 320) await t.shot('cat-command-mobile-320.png');
  }

  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/cat-command', 850);
  await waitFor(`Boolean(document.querySelector('.mod-catcmd-root')?.__catCommand)`, 6000);
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(240);
  const landscape = await measureLayout();
  check('844×390 矮横屏：无横向溢出，舞台与 7 个指令按钮均可见且保持可用高度',
    landscape.scrollW <= landscape.vw + 1
      && landscape.stage.h >= 240 && landscape.stage.w > 700
      && landscape.dockButtons.length === 7 && landscape.dockButtons.every((b) => b.visible && b.w >= 44),
    JSON.stringify({ stage: landscape.stage, dock: landscape.dock, buttons: landscape.dockButtons.map((b) => [b.w, b.h]), scrollW: landscape.scrollW, vw: landscape.vw }));

  /* ========================================================================
     5. 减弱动效与运行期零报错
     ======================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.setReducedMotion(true);
  await t.goto('game/cat-command', 750);
  await waitFor(`Boolean(document.querySelector('.mod-catcmd-root')?.__catCommand)`, 6000);
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-catcmd-root')?.__catCommand?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(160);
  const reduced = await js(`(() => {
    const root = document.querySelector('.mod-catcmd-root');
    const btn = root.querySelector('.mod-catcmd-level');
    return {
      reduced: root.__catCommand.snapshot().reducedMotion,
      transition: getComputedStyle(btn).transitionDuration,
      dockTransition: getComputedStyle(root.querySelector('.mod-catcmd-dock__row button')).transitionDuration,
      levels: root.querySelectorAll('.mod-catcmd-level').length
    };
  })()`);
  await t.setReducedMotion(false);
  check('减弱动效：快照标记生效，关卡卡与指令按钮过渡压缩到几乎瞬间，模块仍可正常开局',
    reduced.reduced === true && parseFloat(reduced.transition) <= 0.001 && parseFloat(reduced.dockTransition) <= 0.001 && reduced.levels === 9,
    JSON.stringify(reduced));

  check('运行期无 JS 异常与 console 错误', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors.slice(0, 6)));

  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);