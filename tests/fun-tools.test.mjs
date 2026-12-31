/**
 * 木鱼 + 游艺厅整活机台 + 共享滑块动效回归（fun-tools）：
 * 1. 静态元数据：电子木鱼为工具箱第 6 件、乱数游艺厅 13 台（新增 4 台整活 / 运气机台），文件与封面齐全；
 * 2. 纯函数：能量换算确定性/范围/发疯分支、电子垃圾每日身份与重抽、抽象词条三要点与复制文案、夸夸吐槽清洗与拼接；
 * 3. 电子木鱼：点击功德/连击、满 10 自动求签、木鱼/大肥鱼切换滑块、摸鱼模式隐藏数字仍累计、音效开关、本地存储、空格敲击、断连；
 * 4. 赛博夸夸 / 吐槽机：默认夸夸、换一句去重、切换吐槽滑块、称呼注入、复制反馈；
 * 5. 打工人能量换算器：四格结果与柱状图、快捷示例、空输入保护、梗图 PNG 导出、复制结果；
 * 6. 今天你是什么电子垃圾：900×1200 画布三模板切换、每日身份固定、一次重抽后禁用并持久化、PNG 导出、复制判词；
 * 7. 抽象词条生成器：16:9 CSS 假封面、页码/进度条/汇报人、换一页、复制全文、无 Canvas；
 * 8. 动效补全：哈希校验页签、文本对比逐行/逐词、赛博名片四模板均有 420ms 共享滑块并真实移动；
 * 9. 手机 390 / 320：电子木鱼与 4 台新机台无横向溢出、一键一屏可达；减弱动效下木鱼无波纹。
 * 运行：node tests/fun-tools.test.mjs [--chrome <path>] [--shots <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite, sleep } from './helpers/browser.mjs';
import { TOOLS, RNG_TOOLS } from '../data.js';
import {
  convertEnergy, formatEnergyText, BRICK_RATE, MILK_TEA_PRICE
} from '../modules/tools/rng-arcade/energy-convert.js';
import {
  IDENTITIES, TEMPLATES as EW_TEMPLATES, identityIndexForDate, pickNextIdentityIndex
} from '../modules/tools/rng-arcade/e-waste-id.js';
import {
  PREFIXES, MIDDLES, ENDINGS, generateBuzzword, buildBuzzwordText
} from '../modules/tools/rng-arcade/buzzword.js';
import { PRAISE_LINES, ROAST_LINES, cleanSubject, pickLine, RECENT_LIMIT } from '../modules/tools/rng-arcade/praise-roast.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'fun-tools' });
const { js, waitFor, check } = t;
let code = 1;

const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);

const installDownloadHook = () => js(`(() => {
  window.__dl = window.__dl || [];
  if (!window.__dlHooked) {
    window.__dlHooked = true;
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function() {
      if (this.download) { window.__dl.push({ download: this.download, href: this.href.slice(0, 5) }); return; }
      return orig.call(this);
    };
  }
  return true;
})()`);

const canvasSignature = (selector) => js(`(() => {
  const c = document.querySelector(${JSON.stringify(selector)});
  if (!c) return 0;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4003) sum = (sum + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) % 1000000007;
  return sum;
})()`);

try {
  // ---------- 1. 静态元数据 ----------
  const tool = TOOLS.find((item) => item.id === 'cyber-muyu');
  const appSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const requiredFiles = [
    'assets/covers/cyber-muyu.svg', 'modules/tools/cyber-muyu.js', 'modules/tools/cyber-muyu.css',
    'modules/tools/rng-arcade/praise-roast.js', 'modules/tools/rng-arcade/praise-roast.css',
    'modules/tools/rng-arcade/energy-convert.js', 'modules/tools/rng-arcade/energy-convert.css',
    'modules/tools/rng-arcade/e-waste-id.js', 'modules/tools/rng-arcade/e-waste-id.css',
    'modules/tools/rng-arcade/buzzword.js', 'modules/tools/rng-arcade/buzzword.css'
  ];
  const missing = requiredFiles.filter((file) => !fs.existsSync(path.join(ROOT, file)));
  const newRng = RNG_TOOLS.filter((item) => ['praise-roast', 'energy-convert', 'e-waste-id', 'buzzword'].includes(item.id));
  const categoryCounts = RNG_TOOLS.reduce((acc, item) => { acc[item.category] = (acc[item.category] || 0) + 1; return acc; }, {});
  check('静态元数据：电子木鱼为工具箱第 6 件、雨窗解压为第 7 件，游艺厅 13 台且新增 4 台文件/封面/注册齐全，分类 2/3/4/4',
    TOOLS.length === 7 && Boolean(tool) && tool.order === 6 && tool.title === '电子木鱼' && tool.accent === '#ffcf7a'
      && TOOLS.some((item) => item.id === 'rain-window' && item.order === 7 && item.title === '雨窗解压')
      && tool.cover === 'assets/covers/cyber-muyu.svg' && Boolean(tool.summary && tool.tags.length >= 3)
      && RNG_TOOLS.length === 13 && newRng.length === 4
      && newRng.every((item) => item.source === 'local' && item.summary.length <= 32 && item.tags.length >= 5 && item.aliases.length >= 8)
      && newRng.find((item) => item.id === 'e-waste-id').category === 'luck'
      && newRng.filter((item) => item.id !== 'e-waste-id').every((item) => item.category === 'create')
      && categoryCounts.food === 2 && categoryCounts.decision === 3 && categoryCounts.luck === 4 && categoryCounts.create === 4
      && missing.length === 0
      && /'cyber-muyu':\s*\(\)\s*=>\s*import\('\.\/modules\/tools\/cyber-muyu\.js'\)/.test(appSource)
      && /'cyber-muyu':\s*'modules\/tools\/cyber-muyu\.css'/.test(appSource),
    JSON.stringify({ tool, count: RNG_TOOLS.length, newRng: newRng.map((item) => item.id), categoryCounts, missing }));

  // ---------- 2. 纯函数契约 ----------
  const e1 = convertEnergy('老板画的一个饼');
  const e1b = convertEnergy('老板画的一个饼');
  const e2 = convertEnergy('一杯奶茶');
  const eNum = convertEnergy('100 块钱');
  const eFried = convertEnergy('什么时候下班');
  const energyText = formatEnergyText(e1);
  const energyPureOk = e1 && e1b
    && JSON.stringify(e1) === JSON.stringify(e1b)
    && e1.hours >= 0.8 && e1.hours <= 18.5 && e1.milkTea >= 0.2 && e1.milkTea <= 32
    && e1.fishIndex >= 3 && e1.fishIndex <= 100 && e1.seconds > 0
    && Math.abs(e1.milkTea - Math.min(32, Math.max(0.2, e1.hours * BRICK_RATE / MILK_TEA_PRICE))) < 0.11
    && e2.hours !== e1.hours && eNum.hours >= 1
    && eFried.isFried === true && eFried.seconds === 0
    && energyText.includes(e1.text) && energyText.includes(e1.hours.toFixed(1)) && energyText.includes('已确诊为赛博牛马')
    && convertEnergy('   ') === null;

  const identitiesOk = IDENTITIES.length >= 10
    && new Set(IDENTITIES.map((item) => item.id)).size === IDENTITIES.length
    && new Set(IDENTITIES.map((item) => item.code)).size === IDENTITIES.length
    && IDENTITIES.every((item) => item.name && item.level && item.verdict && item.symptom && item.do && item.dont && item.role && item.hidden && /^#[0-9a-f]{6}$/i.test(item.color));
  const dateA = identityIndexForDate('2026-12-30');
  const dateA2 = identityIndexForDate('2026-12-30');
  const dateB = identityIndexForDate('2026-12-31');
  let rerollOk = true;
  for (let current = 0; current < IDENTITIES.length; current += 1) {
    for (let roll = 0; roll < IDENTITIES.length - 1; roll += 1) {
      const next = pickNextIdentityIndex(current, roll);
      if (next === current || next < 0 || next >= IDENTITIES.length) rerollOk = false;
    }
  }
  const ewPureOk = identitiesOk && EW_TEMPLATES.map((item) => item.id).join(',') === 'badge,wanted,dossier'
    && dateA === dateA2 && dateA >= 0 && dateA < IDENTITIES.length && dateB >= 0 && dateB < IDENTITIES.length && rerollOk;

  const decks = Array.from({ length: 24 }, () => generateBuzzword());
  const buzzOk = PREFIXES.length >= 6 && MIDDLES.length >= 8 && ENDINGS.length >= 8
    && decks.every((deck) => deck.title && deck.subtitle && deck.points.length === 3 && deck.points.every((p) => p.length >= 8)
      && deck.summary && deck.page.length === 2 && deck.progress >= 48 && deck.progress <= 92
      && buildBuzzwordText(deck).includes(deck.title) && buildBuzzwordText(deck).includes('大肥鱼'))
    && decks.every((deck) => PREFIXES.some((p) => MIDDLES.some((m) => ENDINGS.some((e) => deck.title === `${p}${m}${e}`))))
    && new Set(decks.map((deck) => deck.title)).size >= 8;

  const praiseOk = PRAISE_LINES.length >= 12 && ROAST_LINES.length >= 12 && RECENT_LIMIT === 8
    && cleanSubject('  主人  ') === '主人' && cleanSubject('') === '大肥鱼' && cleanSubject('x'.repeat(30)).length === 12
    && pickLine('praise', []).index >= 0 && pickLine('praise', []).index < PRAISE_LINES.length
    && pickLine('roast', []).render('主人').includes('主人')
    && pickLine('praise', PRAISE_LINES.map((_, i) => i).filter((i) => i !== 3)).index === 3;

  check('纯函数：能量换算确定性/范围/发疯分支、电子垃圾 10 身份与重抽不重复、抽象词条三要点、夸夸吐槽清洗与不重复',
    energyPureOk && ewPureOk && buzzOk && praiseOk,
    JSON.stringify({ e1, e2, eFried, identities: IDENTITIES.length, dateA, dateB, rerollOk, buzzTitles: new Set(decks.map((d) => d.title)).size, praiseOk }));

  // Install download capture before any PNG export.
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await installDownloadHook();

  // ---------- 3. 电子木鱼 ----------
  await t.goto('tool/cyber-muyu', 650);
  await js(`localStorage.removeItem('mod-cyber-muyu-v1'); true`);
  await t.goto('tool/cyber-muyu', 650);
  await waitFor(`Boolean(document.querySelector('.mod-cm-root')) && Boolean(document.querySelector('.mod-cm-hit'))`, 8000);
  await sleep(160);
  const cmInitial = await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    const skin = root.querySelector('[data-cm-skin-btn="woodfish"]');
    const ind = root.querySelector('[data-cm-skin-indicator]');
    return {
      skin: root.dataset.skin, stealth: root.dataset.stealth,
      merits: root.querySelector('[data-cm-merits]').textContent,
      combo: root.querySelector('[data-cm-combo]').textContent,
      best: root.querySelector('[data-cm-best]').textContent,
      hudHidden: root.querySelector('[data-cm-hud]').hidden,
      fortuneHidden: root.querySelector('[data-cm-fortune]').hidden,
      stealthNoteHidden: root.querySelector('[data-cm-stealth-note]').hidden,
      soundPressed: root.querySelector('[data-cm-sound]').getAttribute('aria-pressed'),
      soundLabel: root.querySelector('[data-cm-sound-label]').textContent,
      woodPressed: skin.getAttribute('aria-pressed'),
      indReady: ind.classList.contains('is-ready'), indW: parseFloat(getComputedStyle(ind).width),
      stats: root.querySelectorAll('.mod-cm-stat').length,
      buttons: root.querySelectorAll('button').length
    };
  })()`);
  check('电子木鱼初始：木鱼皮肤、功德/连击/最高连击归零、签文与 HUD 可见、音效开、皮肤滑块就绪',
    cmInitial.skin === 'woodfish' && cmInitial.stealth === 'false' && cmInitial.merits === '0'
      && cmInitial.combo === '×0' && cmInitial.best === '×0' && !cmInitial.hudHidden && !cmInitial.fortuneHidden
      && cmInitial.stealthNoteHidden && cmInitial.soundPressed === 'true' && cmInitial.soundLabel === '音效 开'
      && cmInitial.woodPressed === 'true' && cmInitial.indReady && cmInitial.indW > 20 && cmInitial.stats === 3,
    JSON.stringify(cmInitial));

  // Deterministic non-crit random for the legacy flow (pity is 10 eligible misses).
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);

  for (let i = 0; i < 3; i += 1) {
    await click('[data-cm-hit]');
    await sleep(60);
  }
  const cmAfter3 = await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    return {
      merits: root.querySelector('[data-cm-merits]').textContent,
      combo: root.querySelector('[data-cm-combo]').textContent,
      best: root.querySelector('[data-cm-best]').textContent,
      status: root.querySelector('[data-cm-status]').textContent,
      stored: JSON.parse(localStorage.getItem('mod-cyber-muyu-v1') || '{}')
    };
  })()`);
  check('电子木鱼敲击：3 连击功德 +3、当前/最高连击同步、写入本地存储（含本地日期）',
    cmAfter3.merits === '3' && cmAfter3.combo === '×3' && cmAfter3.best === '×3'
      && cmAfter3.status.includes('今日已敲 3 下') && cmAfter3.stored.merits === 3 && cmAfter3.stored.bestCombo === 3
      && /^\d{4}-\d{2}-\d{2}$/.test(cmAfter3.stored.date),
    JSON.stringify(cmAfter3));

  const skinBefore = await js(`getComputedStyle(document.querySelector('[data-cm-skin-indicator]')).transform`);
  await click('[data-cm-skin-btn="fatfish"]');
  await sleep(480);
  const cmFat = await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    const ind = root.querySelector('[data-cm-skin-indicator]');
    return {
      skin: root.dataset.skin,
      fishPressed: root.querySelector('[data-cm-skin-btn="fatfish"]').getAttribute('aria-pressed'),
      woodPressed: root.querySelector('[data-cm-skin-btn="woodfish"]').getAttribute('aria-pressed'),
      aria: root.querySelector('[data-cm-hit]').getAttribute('aria-label'),
      transform: getComputedStyle(ind).transform,
      fishDisplay: getComputedStyle(root.querySelector('.mod-cm-figure--fatfish')).display,
      woodDisplay: getComputedStyle(root.querySelector('.mod-cm-figure--woodfish')).display,
      storedSkin: JSON.parse(localStorage.getItem('mod-cyber-muyu-v1') || '{}').skin
    };
  })()`);
  await click('[data-cm-hit]');
  await sleep(80);
  const cmFatMerits = await js(`document.querySelector('[data-cm-merits]').textContent`);
  check('电子木鱼皮肤：切到大肥鱼后滑块 420ms 滑动、头像互换、存储更新，敲击累计到 4',
    cmFat.skin === 'fatfish' && cmFat.fishPressed === 'true' && cmFat.woodPressed === 'false'
      && cmFat.aria.includes('大肥鱼') && cmFat.transform !== skinBefore && cmFat.fishDisplay !== 'none'
      && cmFat.woodDisplay === 'none' && cmFat.storedSkin === 'fatfish' && cmFatMerits === '4',
    JSON.stringify({ skinBefore, cmFat, cmFatMerits }));

  await click('[data-cm-stealth]');
  await sleep(80);
  const cmStealthOn = await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    return {
      stealth: root.dataset.stealth,
      pressed: root.querySelector('[data-cm-stealth]').getAttribute('aria-pressed'),
      hudHidden: root.querySelector('[data-cm-hud]').hidden,
      fortuneHidden: root.querySelector('[data-cm-fortune]').hidden,
      noteHidden: root.querySelector('[data-cm-stealth-note]').hidden,
      popDisplay: getComputedStyle(root.querySelector('[data-cm-pop]')).display
    };
  })()`);
  await click('[data-cm-hit]');
  await sleep(80);
  const cmStealthMerits = await js(`({
    shown: document.querySelector('[data-cm-merits]').textContent,
    stored: JSON.parse(localStorage.getItem('mod-cyber-muyu-v1') || '{}').merits
  })`);
  check('电子木鱼摸鱼模式：隐藏 HUD、签文与飘字，隐藏期间仍继续累计功德（DOM 同步到 5 但 HUD 不可见、存储到 5）',
    cmStealthOn.stealth === 'true' && cmStealthOn.pressed === 'true' && cmStealthOn.hudHidden
      && cmStealthOn.fortuneHidden && !cmStealthOn.noteHidden && cmStealthOn.popDisplay === 'none'
      && cmStealthMerits.shown === '5' && cmStealthMerits.stored === 5,
    JSON.stringify({ cmStealthOn, cmStealthMerits }));

  await click('[data-cm-stealth]');
  await sleep(80);
  const cmStealthOff = await js(`({
    stealth: document.querySelector('.mod-cm-root').dataset.stealth,
    hudHidden: document.querySelector('[data-cm-hud]').hidden,
    shown: document.querySelector('[data-cm-merits]').textContent
  })`);
  check('电子木鱼退出摸鱼模式：HUD 恢复并立刻显示隐藏期间累计后的功德 5',
    cmStealthOff.stealth === 'false' && !cmStealthOff.hudHidden && cmStealthOff.shown === '5',
    JSON.stringify(cmStealthOff));

  await click('[data-cm-sound]');
  await sleep(60);
  const cmSoundOff = await js(`({
    pressed: document.querySelector('[data-cm-sound]').getAttribute('aria-pressed'),
    label: document.querySelector('[data-cm-sound-label]').textContent,
    stored: JSON.parse(localStorage.getItem('mod-cyber-muyu-v1') || '{}').sound
  })`);
  const fortuneBeforeDraw = await js(`document.querySelector('[data-cm-fortune-text]').textContent`);
  await click('[data-cm-draw]');
  await waitFor(`document.querySelector('[data-cm-status]').textContent.includes('新签')`, 2500).catch(() => {});
  await sleep(80);
  const cmDraw = await js(`({
    text: document.querySelector('[data-cm-fortune-text]').textContent,
    status: document.querySelector('[data-cm-status]').textContent
  })`);
  check('电子木鱼音效开关与求签：关闭音效写入存储，手动求签更新签文与状态且不与原签重复',
    cmSoundOff.pressed === 'false' && cmSoundOff.label === '音效 关' && cmSoundOff.stored === false
      && cmDraw.text.length >= 8 && cmDraw.text !== fortuneBeforeDraw && cmDraw.status.includes('新签'),
    JSON.stringify({ cmSoundOff, fortuneBeforeDraw, cmDraw }));

  // 5 more taps reach 10 total → auto fortune.
  for (let i = 0; i < 5; i += 1) {
    await click('[data-cm-hit]');
    await sleep(45);
  }
  const cmMilestone = await js(`({
    merits: document.querySelector('[data-cm-merits]').textContent,
    status: document.querySelector('[data-cm-status]').textContent,
    combo: document.querySelector('[data-cm-combo]').textContent,
    best: document.querySelector('[data-cm-best]').textContent
  })`);
  await sleep(1760);
  const cmComboReset = await js(`document.querySelector('[data-cm-combo]').textContent`);
  await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    root.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    return true;
  })()`);
  await sleep(80);
  const cmSpace = await js(`({
    merits: document.querySelector('[data-cm-merits]').textContent,
    combo: document.querySelector('[data-cm-combo]').textContent
  })`);
  const cmMilestoneCombo = Number(cmMilestone.combo.replace(/[^\d]/g, ''));
  const cmMilestoneBest = Number(cmMilestone.best.replace(/[^\d]/g, ''));
  const expectedBest = cmMilestone.best;
  check('电子木鱼里程碑与键盘：累计 10 功德自动求签，1.6 秒后连击断开归零，空格键可继续敲击',
    cmMilestone.merits === '10' && cmMilestone.status.includes('自动求到一支新签')
      && cmMilestoneCombo >= 5 && cmMilestoneBest === cmMilestoneCombo
      && cmComboReset === '×0' && cmSpace.merits === '11' && cmSpace.combo === '×1',
    JSON.stringify({ cmMilestone, cmComboReset, cmSpace }));

  await t.goto('tools', 500);
  await t.goto('tool/cyber-muyu', 600);
  await waitFor(`Boolean(document.querySelector('.mod-cm-root'))`, 8000);
  await sleep(120);
  const cmReload = await js(`({
    skin: document.querySelector('.mod-cm-root').dataset.skin,
    merits: document.querySelector('[data-cm-merits]').textContent,
    best: document.querySelector('[data-cm-best]').textContent,
    sound: document.querySelector('[data-cm-sound]').getAttribute('aria-pressed')
  })`);
  check('电子木鱼刷新恢复：皮肤大肥鱼、功德 11、最高连击保持、音效关闭均从本地存储恢复',
    cmReload.skin === 'fatfish' && cmReload.merits === '11' && cmReload.best === expectedBest && cmReload.sound === 'false',
    JSON.stringify({ cmReload, expectedBest }));
  await js(`Math.random = window.__cmOrigRandom; delete window.__cmOrigRandom; true`);

  // ---------- 4. 赛博夸夸 / 吐槽机 ----------
  await t.goto('tool/rng-arcade/praise-roast', 620);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-pr'))`, 8000);
  await sleep(150);
  const prInit = await js(`(() => {
    const root = document.querySelector('.mod-pr');
    const ind = root.querySelector('.mod-pr-modes .mod-rng-seg__indicator');
    return {
      result: root.querySelector('[data-pr-result]').textContent,
      kicker: root.querySelector('[data-pr-kicker]').textContent,
      modeLabel: root.querySelector('[data-pr-mode-label]').textContent,
      name: root.querySelector('[data-pr-name]').value,
      indReady: Boolean(ind && ind.classList.contains('is-ready')), indW: ind ? parseFloat(getComputedStyle(ind).width) : 0,
      goMinH: root.querySelector('[data-pr-go]').getBoundingClientRect().height
    };
  })()`);
  const prBefore = prInit.result;
  await click('[data-pr-go]');
  await sleep(180);
  const prNext = await js(`document.querySelector('[data-pr-result]').textContent`);
  await click('[data-pr-mode="roast"]');
  await sleep(480);
  const prRoast = await js(`(() => {
    const root = document.querySelector('.mod-pr');
    const ind = root.querySelector('.mod-pr-modes .mod-rng-seg__indicator');
    return {
      mode: root.dataset.mode, tone: root.querySelector('[data-pr-stage]').dataset.tone,
      result: root.querySelector('[data-pr-result]').textContent,
      pressed: root.querySelector('[data-pr-mode="roast"]').getAttribute('aria-pressed'),
      kicker: root.querySelector('[data-pr-kicker]').textContent,
      transform: getComputedStyle(ind).transform,
      status: root.querySelector('[data-pr-status]').textContent
    };
  })()`);
  await js(`(() => {
    const input = document.querySelector('[data-pr-name]');
    input.value = '主人';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await click('[data-pr-go]');
  await sleep(180);
  const prSubject = await js(`document.querySelector('[data-pr-result]').textContent`);
  await click('[data-pr-copy]');
  await sleep(220);
  const prCopy = await js(`({
    text: document.querySelector('[data-pr-copy]').textContent,
    status: document.querySelector('[data-pr-status]').textContent
  })`);
  check('夸夸 / 吐槽机：默认夸夸结果、换一句去重、切吐槽滑块移动与文案切换、称呼注入、复制反馈',
    prInit.result.length > 8 && prInit.kicker.includes('PRAISE') && prInit.modeLabel.includes('夸夸')
      && prInit.indReady && prInit.indW > 30 && prInit.goMinH >= 40
      && prNext !== prBefore && prRoast.mode === 'roast' && prRoast.tone === 'roast'
      && prRoast.pressed === 'true' && prRoast.kicker.includes('ROAST') && prRoast.result !== prNext
      && prSubject.includes('主人') && (prCopy.text.includes('已复制') || prCopy.text.includes('复制失败'))
      && prCopy.status.length > 0,
    JSON.stringify({ prInit, prBefore, prNext, prRoast, prSubject, prCopy }));

  // ---------- 5. 打工人能量换算器 ----------
  await t.goto('tool/rng-arcade/energy-convert', 620);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-ec'))`, 8000);
  await sleep(150);
  const ecIdle = await js(`({
    state: document.querySelector('[data-ec-stage]').dataset.state,
    exportDisabled: document.querySelector('[data-ec-export]').disabled,
    copyDisabled: document.querySelector('[data-ec-copy]').disabled,
    quicks: document.querySelectorAll('[data-ec-quick]').length
  })`);
  await click('[data-ec-go]');
  await sleep(420);
  const ecDone = await js(`(() => {
    const root = document.querySelector('.mod-ec');
    const inputs = ['hours', 'tea', 'fish'].map((key) => root.querySelector('[data-ec-bar="' + key + '"]'));
    return {
      state: root.querySelector('[data-ec-stage]').dataset.state,
      formula: root.querySelector('[data-ec-formula]').textContent,
      hours: root.querySelector('[data-ec-hours]').textContent,
      tea: root.querySelector('[data-ec-tea]').textContent,
      fish: root.querySelector('[data-ec-fish]').textContent,
      seconds: root.querySelector('[data-ec-seconds]').textContent,
      bars: inputs.map((bar) => parseFloat(getComputedStyle(bar).width)),
      barsPct: ['hours', 'tea', 'fish'].map((key) => root.querySelector('[data-ec-bar-label="' + key + '"]').textContent),
      stampVisible: Number(getComputedStyle(root.querySelector('[data-ec-stamp]')).opacity) > 0.9,
      exportDisabled: root.querySelector('[data-ec-export]').disabled,
      copyDisabled: root.querySelector('[data-ec-copy]').disabled,
      status: root.querySelector('[data-ec-status]').textContent
    };
  })()`);
  await click('[data-ec-quick="4"]');
  await sleep(420);
  const ecQuick = await js(`({
    input: document.querySelector('[data-ec-input]').value,
    hours: document.querySelector('[data-ec-hours]').textContent,
    formula: document.querySelector('[data-ec-formula]').textContent
  })`);
  await installDownloadHook();
  await click('[data-ec-export]');
  const ecExported = await waitFor(`(document.querySelector('[data-ec-status]')?.textContent || '').includes('已开始下载')`, 3000);
  const ecDownload = await js(`window.__dl[window.__dl.length - 1] || null`);
  await click('[data-ec-copy]');
  await sleep(220);
  const ecCopyText = await js(`document.querySelector('[data-ec-copy]').textContent`);
  await js(`(() => { const i = document.querySelector('[data-ec-input]'); i.value = '   '; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await click('[data-ec-go]');
  await sleep(120);
  const ecEmpty = await js(`({
    state: document.querySelector('[data-ec-stage]').dataset.state,
    exportDisabled: document.querySelector('[data-ec-export]').disabled,
    status: document.querySelector('[data-ec-status]').textContent,
    tone: document.querySelector('[data-ec-status]').dataset.tone
  })`);
  check('能量换算器：四格结果与柱状图、盖章/警报反馈、快捷示例、900×1200 梗图导出、复制与空输入保护',
    ecIdle.state === 'idle' && ecIdle.exportDisabled && ecIdle.copyDisabled && ecIdle.quicks === 6
      && ecDone.state === 'ready' && ecDone.formula.includes('≈') && ecDone.hours !== '--' && ecDone.tea !== '--' && ecDone.fish !== '--'
      && ecDone.bars.every((w) => w > 4) && ecDone.barsPct.every((p) => /^\d+%$/.test(p))
      && ecDone.stampVisible && !ecDone.exportDisabled && !ecDone.copyDisabled && ecDone.status.includes('赛博牛马')
      && ecQuick.input === '一个紧急需求' && ecQuick.formula.includes('一个紧急需求')
      && ecExported && ecDownload && /^looseck-worker-energy-\d+\.png$/.test(ecDownload.download) && ecDownload.href === 'blob:'
      && (ecCopyText.includes('已复制') || ecCopyText.includes('复制失败'))
      && ecEmpty.state === 'idle' && ecEmpty.exportDisabled && ecEmpty.tone === 'error',
    JSON.stringify({ ecIdle, ecDone, ecQuick, ecExported, ecDownload, ecCopyText, ecEmpty }));

  // ---------- 6. 今天你是什么电子垃圾 ----------
  await t.goto('tool/rng-arcade/e-waste-id', 620);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-et'))`, 8000);
  await sleep(200);
  const etInit = await js(`(() => {
    const root = document.querySelector('.mod-et');
    const c = root.querySelector('[data-et-canvas]');
    const ind = root.querySelector('.mod-et-templates .mod-rng-seg__indicator');
    return {
      name: root.querySelector('[data-et-name]').textContent,
      date: root.querySelector('[data-et-date]').textContent,
      once: root.querySelector('[data-et-once]').textContent,
      drawDisabled: root.querySelector('[data-et-draw]').disabled,
      template: root.dataset.template,
      tplPressed: root.querySelector('[data-et-template="badge"]').getAttribute('aria-pressed'),
      cw: c.width, ch: c.height, cssW: c.getBoundingClientRect().width, cssH: c.getBoundingClientRect().height,
      indReady: Boolean(ind && ind.classList.contains('is-ready')), indW: ind ? parseFloat(getComputedStyle(ind).width) : 0,
      names: ${JSON.stringify(IDENTITIES.map((item) => item.name))},
      stored: JSON.parse(localStorage.getItem('mod-rng-ewaste-v1') || 'null')
    };
  })()`);
  const etSigBadge = await canvasSignature('[data-et-canvas]');
  const etIndBefore = await js(`getComputedStyle(document.querySelector('.mod-et-templates .mod-rng-seg__indicator')).transform`);
  await click('[data-et-template="wanted"]');
  await sleep(480);
  const etWanted = await js(`(() => {
    const root = document.querySelector('.mod-et');
    const ind = root.querySelector('.mod-et-templates .mod-rng-seg__indicator');
    return {
      template: root.dataset.template,
      pressed: root.querySelector('[data-et-template="wanted"]').getAttribute('aria-pressed'),
      transform: getComputedStyle(ind).transform,
      status: root.querySelector('[data-et-status]').textContent
    };
  })()`);
  const etSigWanted = await canvasSignature('[data-et-canvas]');
  await click('[data-et-template="dossier"]');
  await sleep(200);
  const etSigDossier = await canvasSignature('[data-et-canvas]');
  await click('[data-et-template="badge"]');
  await sleep(200);
  const etNameBefore = await js(`document.querySelector('[data-et-name]').textContent`);
  await click('[data-et-draw]');
  await sleep(260);
  const etReroll = await js(`(() => {
    const root = document.querySelector('.mod-et');
    return {
      name: root.querySelector('[data-et-name]').textContent,
      once: root.querySelector('[data-et-once]').textContent,
      drawDisabled: root.querySelector('[data-et-draw]').disabled,
      drawText: root.querySelector('[data-et-draw]').textContent,
      status: root.querySelector('[data-et-status]').textContent,
      stored: JSON.parse(localStorage.getItem('mod-rng-ewaste-v1') || 'null')
    };
  })()`);
  await installDownloadHook();
  await click('[data-et-export]');
  const etExported = await waitFor(`(document.querySelector('[data-et-status]')?.textContent || '').includes('已开始下载')`, 3000);
  const etDownload = await js(`window.__dl[window.__dl.length - 1] || null`);
  await click('[data-et-copy]');
  await sleep(220);
  const etCopy = await js(`({ text: document.querySelector('[data-et-copy]').textContent, status: document.querySelector('[data-et-status]').textContent })`);
  check('电子垃圾身份：按日期固定、工牌 / 通缉令 / 机密档案三卡面 900×1200 各不相同、共享滑块移动、一次重抽后禁用并存储',
    etInit.names.includes(etInit.name) && /今日身份 · \d{4}-\d{2}-\d{2}/.test(etInit.date)
      && etInit.once === '今日重抽 1 / 1' && !etInit.drawDisabled && etInit.template === 'badge'
      && etInit.tplPressed === 'true' && etInit.cw === 900 && etInit.ch === 1200 && etInit.cssW > 180
      && etInit.indReady && etInit.indW > 30 && etSigBadge > 0
      && etWanted.template === 'wanted' && etWanted.pressed === 'true' && etWanted.transform !== etIndBefore
      && etSigWanted > 0 && etSigWanted !== etSigBadge && etSigDossier !== etSigWanted && etSigDossier !== etSigBadge
      && etReroll.name !== etNameBefore && etInit.names.includes(etReroll.name) && etReroll.once === '今日重抽 0 / 1'
      && etReroll.drawDisabled && etReroll.drawText.includes('今日已重抽')
      && etReroll.stored && etReroll.stored.rerolled === true && etReroll.stored.date
      && etExported && etDownload && /^looseck-ewaste-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.png$/.test(etDownload.download) && etDownload.href === 'blob:'
      && (etCopy.text.includes('已复制') || etCopy.text.includes('复制失败')),
    JSON.stringify({ etInit, etWanted, etSigBadge, etSigWanted, etSigDossier, etReroll, etExported, etDownload, etCopy }));

  await t.goto('tool/rng-arcade/buzzword', 500);
  await t.goto('tool/rng-arcade/e-waste-id', 600);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-et'))`, 8000);
  await sleep(150);
  const etReload = await js(`({
    name: document.querySelector('[data-et-name]').textContent,
    once: document.querySelector('[data-et-once]').textContent,
    drawDisabled: document.querySelector('[data-et-draw]').disabled
  })`);
  check('电子垃圾身份刷新保持：当天重抽结果固定，重抽按钮保持禁用',
    etReload.name === etReroll.name && etReload.once === '今日重抽 0 / 1' && etReload.drawDisabled,
    JSON.stringify(etReload));

  // ---------- 7. 抽象词条生成器 ----------
  await t.goto('tool/rng-arcade/buzzword', 620);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-bz'))`, 8000);
  await sleep(150);
  const bzInit = await js(`(() => {
    const root = document.querySelector('.mod-bz');
    const slide = root.querySelector('[data-bz-slide]');
    return {
      title: root.querySelector('[data-bz-title]').textContent,
      subtitle: root.querySelector('[data-bz-subtitle]').textContent,
      points: [...root.querySelectorAll('[data-bz-points] li')].map((li) => li.textContent),
      page: root.querySelector('[data-bz-page]').textContent,
      eyebrow: root.querySelector('[data-bz-eyebrow]').textContent,
      progressW: parseFloat(getComputedStyle(root.querySelector('[data-bz-progress]')).width),
      slideRatio: getComputedStyle(slide).aspectRatio,
      footText: root.querySelector('.mod-bz-slide__foot').textContent,
      canvasCount: root.querySelectorAll('canvas').length,
      text: root.querySelector('[data-bz-text]').textContent
    };
  })()`);
  await click('[data-bz-go]');
  await sleep(280);
  const bzNext = await js(`({
    title: document.querySelector('[data-bz-title]').textContent,
    points: [...document.querySelectorAll('[data-bz-points] li')].map((li) => li.textContent),
    progress: document.querySelector('[data-bz-progress]').style.width,
    status: document.querySelector('[data-bz-status]').textContent
  })`);
  await click('[data-bz-copy]');
  await sleep(220);
  const bzCopy = await js(`({ text: document.querySelector('[data-bz-copy]').textContent, status: document.querySelector('[data-bz-status]').textContent })`);
  check('抽象词条生成器：16:9 CSS 假封面含页码/进度条/汇报人、三条要点与完整文案，换一页换标题，复制提示装专家，无 Canvas',
    bzInit.title.length >= 5 && bzInit.subtitle.length >= 8 && bzInit.points.length === 3 && bzInit.points.every((p) => p.length >= 8)
      && /^\d{2}$/.test(bzInit.page) && bzInit.eyebrow.length >= 4 && bzInit.progressW > 0
      && bzInit.slideRatio.includes('16') && bzInit.footText.includes('大肥鱼') && bzInit.footText.includes('首席摸鱼官')
      && bzInit.canvasCount === 0 && bzInit.text.includes(bzInit.title) && bzInit.text.split('\n').length >= 7
      && bzNext.title !== bzInit.title && bzNext.points.every((p) => p.length >= 8) && /^\d+%$/.test(bzNext.progress)
      && bzNext.status.includes('装专家')
      && (bzCopy.text.includes('已复制') || bzCopy.text.includes('复制失败'))
      && (bzCopy.status.includes('已复制') || bzCopy.status.includes('复制失败')),
    JSON.stringify({ bzInit, bzNext, bzCopy }));

  // ---------- 8. 上一批四工具动效补全：共享滑块 ----------
  await t.goto('tool/mini-bay', 650);
  await waitFor(`document.querySelectorAll('[data-mb-open]').length === 6`, 8000);
  await click('[data-mb-open="hash-check"]');
  await waitFor(`Boolean(document.querySelector('.mod-hc-tabs .mod-hc-indicator.is-ready'))`, 8000);
  await sleep(180);
  const hcBefore = await js(`getComputedStyle(document.querySelector('.mod-hc-tabs .mod-hc-indicator')).transform`);
  await click('[data-hc-tab="file"]');
  await sleep(480);
  const hcAfter = await js(`(() => {
    const ind = document.querySelector('.mod-hc-tabs .mod-hc-indicator');
    const btn = document.querySelector('[data-hc-tab="file"]');
    return { transform: getComputedStyle(ind).transform, selected: btn.getAttribute('aria-selected'), bg: getComputedStyle(btn).backgroundColor, w: parseFloat(getComputedStyle(ind).width) };
  })()`);
  check('动效补全：哈希校验「文本 / 文件」页签共享指示块在切换后 420ms 滑到目标并改用透明底',
    hcBefore !== hcAfter.transform && hcAfter.selected === 'true' && hcAfter.w > 30 && hcAfter.bg === 'rgba(0, 0, 0, 0)',
    JSON.stringify({ hcBefore, hcAfter }));

  await click('[data-mb-open="text-diff"]');
  await waitFor(`Boolean(document.querySelector('.mod-td-modes .mod-td-indicator.is-ready'))`, 8000);
  await sleep(180);
  const tdBefore = await js(`getComputedStyle(document.querySelector('.mod-td-modes .mod-td-indicator')).transform`);
  await click('[data-td-mode="word"]');
  await sleep(480);
  const tdAfter = await js(`(() => {
    const ind = document.querySelector('.mod-td-modes .mod-td-indicator');
    const btn = document.querySelector('[data-td-mode="word"]');
    return { transform: getComputedStyle(ind).transform, pressed: btn.getAttribute('aria-pressed'), bg: getComputedStyle(btn).backgroundColor, w: parseFloat(getComputedStyle(ind).width) };
  })()`);
  check('动效补全：文本对比「逐行 / 逐词」共享指示块滑动到位，选中按钮不再使用实心底色',
    tdBefore !== tdAfter.transform && tdAfter.pressed === 'true' && tdAfter.w > 30 && tdAfter.bg === 'rgba(0, 0, 0, 0)',
    JSON.stringify({ tdBefore, tdAfter }));

  await t.goto('tool/rng-arcade/card-forge', 650);
  await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('.mod-cf-templates .mod-rng-seg__indicator.is-ready'))`, 8000);
  await sleep(180);
  const cfBefore = await js(`getComputedStyle(document.querySelector('.mod-cf-templates .mod-rng-seg__indicator')).transform`);
  await click('[data-cf-template="ticket"]');
  await sleep(480);
  const cfAfter = await js(`(() => {
    const ind = document.querySelector('.mod-cf-templates .mod-rng-seg__indicator');
    const btn = document.querySelector('[data-cf-template="ticket"]');
    const root = document.querySelector('.mod-cf');
    return { transform: getComputedStyle(ind).transform, pressed: btn.getAttribute('aria-pressed'), bg: getComputedStyle(btn).backgroundColor, w: parseFloat(getComputedStyle(ind).width), template: root.dataset.template, radius: getComputedStyle(ind).borderRadius };
  })()`);
  check('动效补全：赛博名片四模板切换条使用共享滑块（420ms 移动、9px 圆角、按钮透明底），模板同步为票根',
    cfBefore !== cfAfter.transform && cfAfter.pressed === 'true' && cfAfter.w > 30 && cfAfter.bg === 'rgba(0, 0, 0, 0)'
      && cfAfter.template === 'ticket' && cfAfter.radius === '9px',
    JSON.stringify({ cfBefore, cfAfter }));

  // ---------- 9. 桌面截图（新工具） ----------
  await t.goto('tool/cyber-muyu', 600);
  await waitFor(`Boolean(document.querySelector('.mod-cm-root'))`, 8000);
  await sleep(200);
  await t.shot('cyber-muyu-desktop.png');
  await t.goto('tool/rng-arcade/praise-roast', 600);
  await waitFor(`Boolean(document.querySelector('.mod-pr'))`, 8000);
  await sleep(180);
  await t.shot('praise-roast-desktop.png');
  await t.goto('tool/rng-arcade/energy-convert', 600);
  await waitFor(`Boolean(document.querySelector('.mod-ec'))`, 8000);
  await click('[data-ec-go]');
  await sleep(420);
  await t.shot('energy-convert-desktop.png');
  await t.goto('tool/rng-arcade/e-waste-id', 600);
  await waitFor(`Boolean(document.querySelector('.mod-et'))`, 8000);
  await click('[data-et-template="dossier"]');
  await sleep(260);
  await t.shot('e-waste-dossier-desktop.png');
  await click('[data-et-template="wanted"]');
  await sleep(260);
  await t.shot('e-waste-wanted-desktop.png');
  await t.goto('tool/rng-arcade/buzzword', 600);
  await waitFor(`Boolean(document.querySelector('.mod-bz'))`, 8000);
  await sleep(180);
  await t.shot('buzzword-desktop.png');

  // ---------- 10. 手机 390 / 320 ----------
  const mobileResults = {};
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await t.setViewport(width, height, { mobile: true, touch: true, dpr: 2 });
    await t.goto('tool/cyber-muyu', 650);
    const cmOk = await waitFor(`Boolean(document.querySelector('.mod-cm-root'))`, 8000);
    await sleep(180);
    const cmMobile = await js(`(() => {
      const root = document.querySelector('.mod-cm-root');
      const hit = root.querySelector('[data-cm-hit]').getBoundingClientRect();
      const stage = root.querySelector('[data-cm-stage]').getBoundingClientRect();
      return {
        docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        rootOverflow: root.scrollWidth - root.clientWidth,
        hitLeft: hit.left, hitRight: hit.right, hitW: hit.width, stageH: stage.height,
        hudVisible: !root.querySelector('[data-cm-hud]').hidden,
        fortuneVisible: !root.querySelector('[data-cm-fortune]').hidden,
        toolsTop: root.querySelector('.mod-cm-tools').getBoundingClientRect().top,
        stageTop: stage.top
      };
    })()`);
    await t.shot(`cyber-muyu-${width}.png`);
    mobileResults[`cm${width}`] = { cmOk, cmMobile };

    const cabinetResults = [];
    for (const route of ['praise-roast', 'energy-convert', 'e-waste-id', 'buzzword']) {
      await t.goto(`tool/rng-arcade/${route}`, 550);
      const rootSel = route === 'praise-roast' ? '.mod-pr' : route === 'energy-convert' ? '.mod-ec' : route === 'e-waste-id' ? '.mod-et' : '.mod-bz';
      const ok = await waitFor(`document.querySelector('[data-rng-host]')?.dataset.state === 'ready' && Boolean(document.querySelector('${rootSel}'))`, 8000);
      await sleep(140);
      const m = await js(`(() => {
        const root = document.querySelector('.mod-rng-root');
        const host = root.querySelector('[data-rng-host]');
        const back = root.querySelector('[data-rng-back]').getBoundingClientRect();
        const child = host.querySelector('${rootSel}');
        const r = child ? child.getBoundingClientRect() : null;
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          rootOverflow: root.scrollWidth - root.clientWidth,
          hostOverflow: host.scrollWidth - host.clientWidth,
          backH: back.height,
          childRight: r ? r.right : 0, childLeft: r ? r.left : 0,
          buttons: [...host.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect().height)
        };
      })()`);
      cabinetResults.push({ route, ok, ...m });
      if (width === 390) await t.shot(`${route}-${width}.png`);
    }
    mobileResults[`cab${width}`] = cabinetResults;
  }
  const cm390 = mobileResults.cm390;
  const cm320 = mobileResults.cm320;
  const cmMobileOk = [cm390, cm320].every(({ cmOk, cmMobile }) => cmOk && cmMobile.docOverflow <= 1 && cmMobile.rootOverflow <= 1
    && cmMobile.hitW >= (cmMobile === cm390.cmMobile ? 340 : 280) && cmMobile.stageH >= 190
    && cmMobile.hudVisible && cmMobile.fortuneVisible && cmMobile.hitLeft >= 0 && cmMobile.hitRight <= (cmMobile === cm390.cmMobile ? 390 : 320));
  check('手机 390 / 320 电子木鱼：无横向溢出、点击区满宽且 ≥190px 高、HUD 与签文可见',
    cmMobileOk, JSON.stringify({ cm390, cm320 }));
  const cabAll = [...mobileResults.cab390, ...mobileResults.cab320];
  const cabBad = cabAll.filter((m) => !m.ok || m.docOverflow > 1 || m.rootOverflow > 1 || m.hostOverflow > 1 || m.backH < 44
    || m.childLeft < -1 || m.childRight > (mobileResults.cab390.includes(m) ? 391 : 321) || m.buttons.some((h) => h > 0 && h < 28));
  check('手机 390 / 320 四台整活机台：全部挂载、无横向溢出、舞台返回键 ≥44px、操作按钮高度正常',
    cabAll.length === 8 && cabBad.length === 0, JSON.stringify(cabBad));

  // ---------- 11. 减弱动效 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(true);
  await t.goto('tool/cyber-muyu', 650);
  await waitFor(`Boolean(document.querySelector('.mod-cm-root'))`, 8000);
  await sleep(100);
  const beforeReducedMerits = await js(`Number(document.querySelector('[data-cm-merits]').textContent)`);
  await click('[data-cm-hit]');
  await sleep(80);
  const cmReduced = await js(`({
    merits: Number(document.querySelector('[data-cm-merits]').textContent),
    ripples: document.querySelectorAll('.mod-cm-ripple').length,
    animations: document.querySelector('.mod-cm-root').getAnimations({ subtree: true }).length
  })`);
  check('减弱动效：电子木鱼仍可敲击累计且不生成波纹/动画，数值状态正常更新',
    cmReduced.merits === beforeReducedMerits + 1 && cmReduced.ripples === 0 && cmReduced.animations === 0,
    JSON.stringify({ beforeReducedMerits, cmReduced }));
  await t.setReducedMotion(false);

  // 外部 IP 天气探测（ipwho.is）在测试环境偶发 429，与本任务工具无关，不计入运行时错误。
  for (let i = t.runtimeErrors.length - 1; i >= 0; i -= 1) {
    if (/ipwho\.is/.test(t.runtimeErrors[i])) t.runtimeErrors.splice(i, 1);
  }
  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);
