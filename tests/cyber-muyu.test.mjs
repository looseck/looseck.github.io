/**
 * 赛博木鱼 / 功德舱专项回归：
 * - 终端 HUD 版式与等宽不换行模式切换、44px 触控胶囊；
 * - 木槌真实落点弧线、接触挤压、涟漪与粒子池上限；
 * - 连击暴击（约 10% + 10 次保底、10×连击数、飘字/粒子/和弦/可关震动）与自动求签跨阈值；
 * - 大肥鱼水花按连击增长并 clamp 上限、暴击金柱/彩虹、断连回落、不遮挡主体层；
 * - 1.6 秒连击窗、摸鱼暂停衰减、10/20/50 里程碑、手动求签扫描动画；
 * - 375×667 / 390×844 / 320×568 / 844×390 布局、减弱动效、切路由清理；
 * 运行：TEST_SHOTS_DIR=/tmp/cm-shots node tests/cyber-muyu.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';
import { CYBER_MUYU_CONFIG } from '../modules/tools/cyber-muyu.js';

const t = await launchTestSite({ name: 'cyber-muyu' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;
  const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  const shots = [];
  const shot = async (name) => {
    await t.shot(name);
    shots.push(name);
  };

  const waitRoot = async () => {
    await waitFor(`Boolean(document.querySelector('.mod-cm-root')) && Boolean(document.querySelector('[data-cm-hit]'))`, 8000);
    await sleep(140);
  };

  const openFresh = async (wait = 520) => {
    await t.goto('tools', 260);
    await js(`localStorage.removeItem('mod-cyber-muyu-v1'); true`);
    await t.goto('tool/cyber-muyu', wait);
    await waitRoot();
  };

  const readState = () => js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    if (!root) return null;
    const stage = root.querySelector('[data-cm-stage]');
    const mallet = root.querySelector('.mod-cm-mallet');
    const figures = [...root.querySelectorAll('.mod-cm-figure')].map((el) => ({
      cls: el.className,
      display: getComputedStyle(el).display,
      z: getComputedStyle(el).zIndex
    }));
    const activeParticles = [...root.querySelectorAll('.mod-cm-particle')].filter((el) => /--/.test(el.className));
    return {
      skin: root.dataset.skin,
      stealth: root.dataset.stealth,
      merits: root.querySelector('[data-cm-merits]').textContent,
      combo: root.querySelector('[data-cm-combo]').textContent,
      best: root.querySelector('[data-cm-best]').textContent,
      comboBadge: root.querySelector('[data-cm-combo-text]').textContent,
      comboBadgeActive: root.querySelector('[data-cm-combo-badge]').classList.contains('is-active'),
      status: root.querySelector('[data-cm-status]').textContent,
      fortune: root.querySelector('[data-cm-fortune-text]').textContent,
      pop: root.querySelector('[data-cm-pop]').textContent,
      critPop: root.querySelector('[data-cm-crit-pop]').textContent,
      milestoneHidden: root.querySelector('[data-cm-milestone]').hidden,
      milestoneText: root.querySelector('[data-cm-milestone]').textContent,
      isCrit: stage.classList.contains('is-crit'),
      lastCrit: stage.dataset.cmLastCrit || null,
      lastGain: stage.dataset.cmLastGain || null,
      fountainH: Number(stage.dataset.cmFountainHeight || 0),
      fountainW: Number(stage.dataset.cmFountainWidth || 0),
      fountainCount: Number(stage.dataset.cmFountainCount || 0),
      impact: Number(stage.dataset.cmImpact || 0),
      poolTotal: root.querySelectorAll('.mod-cm-particle').length,
      poolActive: activeParticles.length,
      goldBubbles: root.querySelectorAll('.mod-cm-particle--goldbubble').length,
      ripples: root.querySelectorAll('.mod-cm-ripple').length,
      malletAnimations: mallet ? mallet.getAnimations().length : 0,
      malletTransform: mallet ? getComputedStyle(mallet).transform : 'none',
      figureAnimations: root.querySelector('.mod-cm-figure--woodfish').getAnimations().length
        + root.querySelector('.mod-cm-figure--fatfish').getAnimations().length,
      fishTailAnimations: root.querySelector('.mod-cm-fish-tail').getAnimations().length,
      jetAnimations: root.querySelector('[data-cm-jet]').getAnimations().length,
      rainbowAnimations: root.querySelector('[data-cm-rainbow]').getAnimations().length,
      rootAnimations: root.getAnimations({ subtree: true }).length,
      stored: JSON.parse(localStorage.getItem('mod-cyber-muyu-v1') || '{}'),
      fxBackZ: getComputedStyle(root.querySelector('[data-cm-particles]')).zIndex,
      fxFrontZ: getComputedStyle(root.querySelector('[data-cm-sparks]')).zIndex,
      frontParticles: root.querySelectorAll('[data-cm-sparks] .mod-cm-particle').length,
      figureZ: getComputedStyle(root.querySelector('.mod-cm-figure--fatfish')).zIndex,
      rippleZ: getComputedStyle(root.querySelector('[data-cm-ripples]')).zIndex
    };
  })()`);

  const clickHit = async (count, gap = 55) => {
    for (let i = 0; i < count; i += 1) {
      await click('[data-cm-hit]');
      if (gap) await sleep(gap);
    }
  };

  // ---------- 1. 配置契约 ----------
  check(
    '配置契约：连击窗 1.5–2s、暴击率约 8%–12%、10×连击、保底 10 次、粒子与喷泉有明确上限',
    CYBER_MUYU_CONFIG.comboWindow >= 1500 && CYBER_MUYU_CONFIG.comboWindow <= 2000
      && CYBER_MUYU_CONFIG.critChance >= 0.08 && CYBER_MUYU_CONFIG.critChance <= 0.12
      && CYBER_MUYU_CONFIG.critMultiplier === 10 && CYBER_MUYU_CONFIG.critPity === 10
      && CYBER_MUYU_CONFIG.maxParticles <= 64
      && CYBER_MUYU_CONFIG.fountainMaxHeight <= 160 && CYBER_MUYU_CONFIG.fountainMaxWidth <= 96
      && CYBER_MUYU_CONFIG.fountainMaxParticles <= 20
      && CYBER_MUYU_CONFIG.milestones.includes(10) && CYBER_MUYU_CONFIG.milestones.includes(20) && CYBER_MUYU_CONFIG.milestones.includes(50),
    JSON.stringify(CYBER_MUYU_CONFIG)
  );

  // ---------- 2. 桌面初始版式 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openFresh();
  const desktop = await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    const skins = [...root.querySelectorAll('[data-cm-skin-btn]')];
    const toggles = [...root.querySelectorAll('.mod-cm-toggle')];
    const stage = root.querySelector('[data-cm-stage]');
    const cs = getComputedStyle(stage);
    return {
      skinCount: skins.length,
      skinWidths: skins.map((b) => b.getBoundingClientRect().width),
      skinHeights: skins.map((b) => b.getBoundingClientRect().height),
      skinWhiteSpace: getComputedStyle(skins[1]).whiteSpace,
      skinPressed: skins.map((b) => b.getAttribute('aria-pressed')),
      skinIndicatorBorder: getComputedStyle(root.querySelector('[data-cm-skin-indicator]')).boxShadow,
      toggleLabels: toggles.map((b) => b.textContent.replace(/\\s+/g, ' ').trim()),
      toggleHeights: toggles.map((b) => b.getBoundingClientRect().height),
      toggleTop: root.querySelector('.mod-cm-tools').getBoundingClientRect().top,
      skinsTop: root.querySelector('.mod-cm-skins').getBoundingClientRect().top,
      clipPath: cs.clipPath,
      hasSigil: Boolean(root.querySelector('.mod-cm-sigil svg')),
      hasMotes: root.querySelectorAll('.mod-cm-motes i').length,
      hasGrid: Boolean(root.querySelector('.mod-cm-grid')),
      hasScanlines: Boolean(root.querySelector('.mod-cm-scanlines')),
      malletSvg: Boolean(root.querySelector('.mod-cm-mallet svg')),
      woodSvg: Boolean(root.querySelector('.mod-cm-figure--woodfish svg')),
      fishSvg: Boolean(root.querySelector('.mod-cm-figure--fatfish svg')),
      goldLines: root.querySelectorAll('.mod-cm-gold-line path, .mod-cm-gold-line rect, .mod-cm-gold-line circle').length,
      fishLayers: root.querySelectorAll('.mod-cm-figure--fatfish svg path, .mod-cm-figure--fatfish svg circle, .mod-cm-figure--fatfish svg rect').length,
      statCount: root.querySelectorAll('.mod-cm-stat').length,
      statCodes: root.querySelectorAll('.mod-cm-stat__code').length,
      drawH: root.querySelector('[data-cm-draw]').getBoundingClientRect().height
    };
  })()`);
  check(
    '桌面初始：木鱼 / 大肥鱼等宽不换行且选中金青描边；顶栏状态胶囊同行；功德舱含切角终端框 / 法阵 / 网格 / 扫描线 / 光点 / 像素槌',
    desktop.skinCount === 2 && Math.abs(desktop.skinWidths[0] - desktop.skinWidths[1]) <= 1
      && desktop.skinWidths[0] >= 90 && desktop.skinHeights.every((h) => h >= 44)
      && desktop.skinWhiteSpace === 'nowrap' && desktop.skinPressed[0] === 'true'
      && desktop.skinIndicatorBorder.includes('rgb(255, 207, 122)')
      && desktop.toggleLabels.length === 3 && desktop.toggleLabels[0].includes('摸鱼模式')
      && desktop.toggleLabels[1] === '音效 开' && desktop.toggleLabels[2] === '震动 开'
      && desktop.toggleHeights.every((h) => h >= 34) && Math.abs(desktop.toggleTop - desktop.skinsTop) < 18
      && desktop.clipPath.includes('polygon') && desktop.hasSigil && desktop.hasMotes === 6
      && desktop.hasGrid && desktop.hasScanlines && desktop.malletSvg && desktop.woodSvg && desktop.fishSvg
      && desktop.goldLines >= 5 && desktop.fishLayers >= 14 && desktop.statCount === 3 && desktop.statCodes === 3
      && desktop.drawH >= 44,
    JSON.stringify(desktop)
  );

  // ---------- 3. 木鱼敲击：木槌真实弧线 + 接触挤压 + 涟漪/粒子 ----------
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  const beforeWood = await readState();
  await click('[data-cm-hit]');
  await sleep(35);
  const midWood = await js(`(() => {
    const mallet = document.querySelector('.mod-cm-mallet');
    const anim = mallet.getAnimations()[0];
    const frames = anim ? anim.effect.getKeyframes().map((k) => k.transform).join(' | ') : '';
    return { anims: mallet.getAnimations().length, frames, state: document.querySelector('[data-cm-hit]').getAttribute('aria-label') };
  })()`);
  const woodContact = await js(`(() => {
    const mallet = document.querySelector('.mod-cm-mallet');
    const anim = mallet.getAnimations()[0];
    if (!anim) return null;
    const kfs = anim.effect.getKeyframes();
    const contact = kfs.find((k) => Math.abs(Number(k.offset) - 0.46) < 0.02) || kfs[2];
    const duration = Number(anim.effect.getComputedTiming().duration) || 256;
    const contactMs = duration * (Number(contact.offset) || 0.46);
    anim.pause();
    anim.currentTime = contactMs;
    const tip = mallet.querySelector('.mod-cm-mallet-tip').getBoundingClientRect();
    const svg = document.querySelector('.mod-cm-figure--woodfish svg').getBoundingClientRect();
    const cx = tip.left + tip.width / 2;
    const cy = tip.top + tip.height / 2;
    const sx = svg.left + svg.width * (203 / 280);
    const sy = svg.top + svg.height * (70 / 210);
    const W = mallet.offsetWidth;
    const dist = Math.hypot(cx - sx, cy - sy);
    anim.play();
    return { dist, ratio: dist / W, right: cx - sx, above: sy - cy, contactMs };
  })()`);
  await sleep(150);
  const hitWood = await readState();
  const woodFramesOk = /translate\((?:-|\d)/.test(midWood.frames)
    && /rotate\((?:-?\d+)/.test(midWood.frames)
    && midWood.frames.split(' | ').some((frame) => /translate\((?!0px, 0px)/.test(frame));
  check(
    '木鱼敲击：木槌从右上斜角走非零位移弧线，接触帧槌头真正压在木鱼右上敲击点，压扁回弹并迸出涟漪 / 像素粒子，普通收益 +1',
    beforeWood.impact === 0 && midWood.anims >= 1 && woodFramesOk
      && hitWood.impact === beforeWood.impact + 1 && hitWood.merits === String(Number(beforeWood.merits) + 1)
      && hitWood.lastCrit === 'false' && hitWood.lastGain === '1'
      && hitWood.figureAnimations >= 1 && hitWood.ripples >= 1 && hitWood.poolActive >= 1
      && hitWood.poolTotal <= CYBER_MUYU_CONFIG.maxParticles && hitWood.pop.includes('功德 +1')
      && hitWood.status.includes('今日已敲 1 下')
      && woodContact && woodContact.ratio >= 0.12 && woodContact.ratio <= 0.42
      && woodContact.right > 0 && woodContact.above > 0,
    JSON.stringify({ midWood, woodContact, beforeWood: { impact: beforeWood.impact, merits: beforeWood.merits }, hitWood })
  );

  // ---------- 4. 连击暴击：combo 4 触发，+40 并跨过 4 个自动求签阈值 ----------
  await js(`window.__vib = []; try { Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { isActive: true, hasBeenActive: true } }); } catch {} try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (v) => { window.__vib.push(v); return true; } }); } catch {} true`);
  await clickHit(2, 60); // combo 2, 3 (random 0.99, no crit)
  const beforeCrit = await readState();
  await js(`Math.random = () => 0; true`);
  await click('[data-cm-hit]');
  await waitFor(`document.querySelector('[data-cm-crit-pop]')?.textContent.includes('功德暴击 +40')`, 2000);
  const critWood = await readState();
  const critVib = await js(`window.__vib.slice()`);
  const critFortuneChanged = critWood.fortune !== beforeCrit.fortune;
  check(
    '连击暴击：连击 4 时本次功德按 1×4×10=+40 结算并写入存档，飘「暴击 / CRITICAL MERIT」+「功德暴击 +40」，金纹全亮 / 法阵展开 / 金色粒子 / 微震 / 自动求签',
    beforeCrit.combo === '×3' && beforeCrit.lastCrit === 'false'
      && critWood.combo === '×4' && critWood.best === '×4'
      && Number(critWood.merits) === Number(beforeCrit.merits) + 40
      && critWood.lastCrit === 'true' && critWood.lastGain === '40'
      && critWood.critPop.includes('暴击 / CRITICAL MERIT') && critWood.critPop.includes('功德暴击 +40')
      && critWood.isCrit && critWood.poolActive >= 10 && critWood.goldBubbles >= 0
      && critWood.status.includes('自动求到一支新签') && critFortuneChanged
      && critVib.includes(24) && critWood.stored.merits === Number(critWood.merits)
      && critWood.jetAnimations >= 1,
    JSON.stringify({ beforeCrit: { combo: beforeCrit.combo, merits: beforeCrit.merits }, critWood, critVib, critFortuneChanged })
  );

  // ---------- 5. 震动可关并持久化 ----------
  await sleep(700);
  await click('[data-cm-vibrate]');
  await sleep(60);
  const vibOff = await js(`({
    pressed: document.querySelector('[data-cm-vibrate]').getAttribute('aria-pressed'),
    label: document.querySelector('[data-cm-vibrate-label]').textContent,
    stored: JSON.parse(localStorage.getItem('mod-cyber-muyu-v1') || '{}').vibrate,
    vib: window.__vib.slice()
  })`);
  await js(`window.__vib = []; Math.random = () => 0.99; true`);
  await sleep(1750);
  await clickHit(2, 60);
  await js(`Math.random = () => 0; true`);
  await click('[data-cm-hit]');
  await waitFor(`document.querySelector('[data-cm-crit-pop]')?.textContent.includes('功德暴击 +30')`, 2000);
  const critNoVib = await readState();
  const vibAfterCrit = await js(`window.__vib.slice()`);
  check(
    '震动开关：关闭后写入存档为 false，再触发连击暴击不调用震动；震动特效与暴击结算仍保留',
    vibOff.pressed === 'false' && vibOff.label === '震动 关' && vibOff.stored === false
      && critNoVib.combo === '×3' && critNoVib.lastCrit === 'true' && critNoVib.lastGain === '30' && vibAfterCrit.length === 0,
    JSON.stringify({ vibOff, critNoVib: { lastCrit: critNoVib.lastCrit, lastGain: critNoVib.lastGain }, vibAfterCrit })
  );

  // ---------- 6. 保底暴击：连续 10 次未暴击后第 11 次可暴击生效 ----------
  await openFresh();
  await click('[data-cm-sound]'); // keep audio quiet in test
  await js(`localStorage.removeItem('mod-cyber-muyu-v1'); window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  await clickHit(11, 40); // combo 1..11: eligible combo 2..11 = 10 misses
  const pityBefore = await readState();
  await click('[data-cm-hit]'); // combo 12 forced crit
  await waitFor(`document.querySelector('[data-cm-crit-pop]')?.textContent.includes('功德暴击 +120')`, 2000);
  const pityAfter = await readState();
  check(
    '暴击保底：随机始终不中时，连续 10 次连击未暴击后第 11 次有效连击（combo 12）必出暴击，收益 12×10=+120',
    pityBefore.combo === '×11' && pityBefore.lastCrit === 'false'
      && pityAfter.combo === '×12' && pityAfter.lastCrit === 'true' && pityAfter.lastGain === '120'
      && Number(pityAfter.merits) === Number(pityBefore.merits) + 120
      && pityAfter.critPop.includes('功德暴击 +120'),
    JSON.stringify({ pityBefore: { combo: pityBefore.combo, merits: pityBefore.merits, lastCrit: pityBefore.lastCrit }, pityAfter })
  );
  await js(`Math.random = window.__cmOrigRandom; delete window.__cmOrigRandom; true`);

  // ---------- 7. 手动求签扫描动画 ----------
  await openFresh();
  await click('[data-cm-sound]');
  const drawBefore = await readState();
  await click('[data-cm-draw]');
  await sleep(40);
  const drawScan = await js(`({
    scanning: document.querySelector('[data-cm-fortune]').classList.contains('is-scanning'),
    status: document.querySelector('[data-cm-status]').textContent,
    text: document.querySelector('[data-cm-fortune-text]').textContent
  })`);
  await sleep(430);
  const drawAfter = await readState();
  check(
    '手动求签：先进入 360ms 扫描解码态（is-scanning + 扫描文案），结束后更新签文并清除扫描态，不与原签重复',
    drawScan.scanning && drawScan.status.includes('扫描签文') && drawScan.text === drawBefore.fortune
      && !drawAfter.fortune.toLowerCase().includes('scanning')
      && drawAfter.fortune !== drawBefore.fortune && drawAfter.fortune.length >= 8
      && drawAfter.status.includes('新签')
      && !(await js(`document.querySelector('[data-cm-fortune]').classList.contains('is-scanning')`)),
    JSON.stringify({ drawScan, before: drawBefore.fortune, after: drawAfter.fortune, status: drawAfter.status })
  );

  // ---------- 8. 连击倒计时、摸鱼暂停衰减、断连 ----------
  await openFresh();
  await click('[data-cm-sound]');
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  await clickHit(2, 55);
  const comboOn = await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    const meter = root.querySelector('[data-cm-combo-meter]');
    const anim = meter.getAnimations()[0];
    return {
      combo: root.querySelector('[data-cm-combo]').textContent,
      badge: root.querySelector('[data-cm-combo-text]').textContent,
      badgeActive: root.querySelector('[data-cm-combo-badge]').classList.contains('is-active'),
      animCount: meter.getAnimations().length,
      playState: anim ? anim.playState : 'none'
    };
  })()`);
  await click('[data-cm-stealth]');
  await sleep(1900);
  const stealthPaused = await js(`(() => {
    const root = document.querySelector('.mod-cm-root');
    const anim = root.querySelector('[data-cm-combo-meter]').getAnimations()[0];
    return {
      stealth: root.dataset.stealth,
      combo: root.querySelector('[data-cm-combo]').textContent,
      badgeAnim: anim ? anim.playState : 'none',
      hudHidden: root.querySelector('[data-cm-hud]').hidden,
      fortuneHidden: root.querySelector('[data-cm-fortune]').hidden
    };
  })()`);
  await click('[data-cm-stealth]');
  await sleep(800);
  const comboAfterResume = await js(`document.querySelector('[data-cm-combo]').textContent`);
  await sleep(1050);
  const comboDecayed = await readState();
  check(
    '连击窗与摸鱼暂停：2 连击显示「连击 ×2」徽章与细倒计时；摸鱼 1.9s 期间倒计时暂停不断连，退出后仍保留一段时间再于约 1.6s 断连归零并回落水花',
    comboOn.combo === '×2' && comboOn.badge === '连击 ×2' && comboOn.badgeActive && comboOn.animCount === 1
      && stealthPaused.stealth === 'true' && stealthPaused.combo === '×2' && stealthPaused.badgeAnim === 'paused'
      && stealthPaused.hudHidden && stealthPaused.fortuneHidden
      && comboAfterResume === '×2' && comboDecayed.combo === '×0'
      && comboDecayed.fountainH === 0 && comboDecayed.comboBadge === '连击待机',
    JSON.stringify({ comboOn, stealthPaused, comboAfterResume, comboDecayed: { combo: comboDecayed.combo, fountainH: comboDecayed.fountainH, badge: comboDecayed.comboBadge } })
  );

  // ---------- 9. 10 连击里程碑 + 彩蛋签文 ----------
  await openFresh();
  await click('[data-cm-sound]');
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  const milestoneBefore = await readState();
  await clickHit(10, 35);
  const milestoneOn = await readState();
  await sleep(1100);
  const milestoneAfter = await readState();
  check(
    '连击里程碑：连续 10 连击触发「连击 ×10 · 功德圆满」短徽章与彩蛋签文 / 自动求签提示，约 1 秒后自动收起不刷屏',
    milestoneOn.combo === '×10' && !milestoneOn.milestoneHidden
      && milestoneOn.milestoneText.includes('连击 ×10 · 功德圆满')
      && milestoneOn.status.includes('自动求到一支新签') && milestoneOn.status.includes('功德圆满')
      && milestoneOn.fortune !== milestoneBefore.fortune
      && Number(milestoneOn.merits) === 10 && milestoneOn.lastCrit === 'false'
      && milestoneAfter.milestoneHidden && milestoneAfter.milestoneText === '',
    JSON.stringify({ before: milestoneBefore.fortune, milestoneOn: { combo: milestoneOn.combo, hidden: milestoneOn.milestoneHidden, text: milestoneOn.milestoneText, status: milestoneOn.status, fortune: milestoneOn.fortune }, milestoneAfter: { hidden: milestoneAfter.milestoneHidden, text: milestoneAfter.milestoneText } })
  );
  await js(`Math.random = window.__cmOrigRandom; delete window.__cmOrigRandom; true`);

  // ---------- 10. 大肥鱼水花：随连击增粗增高、上限 clamp、断连回落 ----------
  await openFresh();
  await click('[data-cm-sound]');
  await click('[data-cm-skin-btn="fatfish"]');
  await sleep(460);
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  await click('[data-cm-hit]');
  await sleep(120);
  const fish1 = await readState();
  // 7 more taps => combo 8 (eligible misses 2..8 = 7 < pity)
  for (let i = 0; i < 7; i += 1) {
    await js(`document.querySelector('[data-cm-hit]').click(); true`);
  }
  await sleep(120);
  const fish8 = await readState();
  // Reset, then 8 taps => combo 8 again for screenshot
  await sleep(1720);
  const fishReset = await readState();
  for (let i = 0; i < 8; i += 1) {
    await js(`document.querySelector('[data-cm-hit]').click(); true`);
  }
  await sleep(150);
  const fish8b = await readState();
  check(
    '大肥鱼水花：每次敲击冒出上喷泡泡 / 水滴并挤压摆尾，水花高度 / 宽度 / 粒子数随连击增长，断连后归零回落',
    fish1.skin === 'fatfish' && fish1.fountainH > 0 && fish1.fountainW > 0 && fish1.fountainCount >= 4
      && fish1.poolActive >= 4 && fish1.frontParticles >= 4 && fish1.fxFrontZ > fish1.figureZ
      && fish1.figureAnimations >= 1 && fish1.fishTailAnimations >= 1
      && fish1.figureZ > fish1.fxBackZ && fish1.figureZ > fish1.rippleZ
      && fish8.fountainH > fish1.fountainH && fish8.fountainW > fish1.fountainW && fish8.fountainCount >= fish1.fountainCount
      && fish8.fountainH <= CYBER_MUYU_CONFIG.fountainMaxHeight && fish8.fountainW <= CYBER_MUYU_CONFIG.fountainMaxWidth
      && fish8.fountainCount <= CYBER_MUYU_CONFIG.fountainMaxParticles
      && fishReset.combo === '×0' && fishReset.fountainH === 0 && fishReset.fountainW === 0 && fishReset.fountainCount === 0
      && fish8b.combo === '×8' && fish8b.fountainH === fish8.fountainH,
    JSON.stringify({ fish1: { h: fish1.fountainH, w: fish1.fountainW, c: fish1.fountainCount, front: fish1.frontParticles, z: [fish1.fxBackZ, fish1.figureZ, fish1.rippleZ, fish1.fxFrontZ] }, fish8: { h: fish8.fountainH, w: fish8.fountainW, c: fish8.fountainCount }, fishReset: { combo: fishReset.combo, h: fishReset.fountainH }, fish8b: { h: fish8b.fountainH } })
  );

  // ---------- 11. 大肥鱼暴击金柱 / 彩虹 / 大鲸鱼泡泡 + 粒子池硬上限 ----------
  await openFresh();
  await click('[data-cm-sound]');
  await click('[data-cm-skin-btn="fatfish"]');
  await sleep(460);
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  for (let i = 0; i < 3; i += 1) await click('[data-cm-hit]');
  await sleep(60);
  await js(`Math.random = () => 0; true`);
  await click('[data-cm-hit]');
  await sleep(90);
  const fishCrit = await readState();
  // Stress 30 clicks in one tick: fountain caps + particle pool never exceed 48
  await js(`Math.random = () => 0.99; const b = document.querySelector('[data-cm-hit]'); for (let i = 0; i < 30; i += 1) b.click(); true`);
  await sleep(80);
  const fishCap = await readState();
  check(
    '大肥鱼暴击：触发金色水柱 / 小彩虹 / 金色大鲸鱼泡泡与更大水花，暴击加成 40 并受上限约束；30 连点压力下喷泉高度 / 宽度 / 粒子数与池总量全部硬上限钳制',
    fishCrit.lastCrit === 'true' && fishCrit.lastGain === '40' && fishCrit.isCrit
      && fishCrit.jetAnimations >= 1 && fishCrit.rainbowAnimations >= 1
      && fishCrit.goldBubbles >= 1 && fishCrit.fountainH <= CYBER_MUYU_CONFIG.fountainMaxHeight
      && fishCrit.fountainW <= CYBER_MUYU_CONFIG.fountainMaxWidth
      && fishCrit.fountainCount <= CYBER_MUYU_CONFIG.fountainMaxParticles
      && fishCrit.poolTotal <= CYBER_MUYU_CONFIG.maxParticles
      && fishCap.combo === '×34' && fishCap.fountainH === CYBER_MUYU_CONFIG.fountainMaxHeight
      && fishCap.fountainW === CYBER_MUYU_CONFIG.fountainMaxWidth
      && fishCap.fountainCount === CYBER_MUYU_CONFIG.fountainMaxParticles
      && fishCap.poolTotal <= CYBER_MUYU_CONFIG.maxParticles && fishCap.poolActive <= CYBER_MUYU_CONFIG.maxParticles
      && fishCap.poolActive >= 8,
    JSON.stringify({ fishCrit: { crit: fishCrit.lastCrit, gain: fishCrit.lastGain, isCrit: fishCrit.isCrit, jet: fishCrit.jetAnimations, rainbow: fishCrit.rainbowAnimations, gold: fishCrit.goldBubbles, h: fishCrit.fountainH, w: fishCrit.fountainW, c: fishCrit.fountainCount, pool: fishCrit.poolTotal }, fishCap: { combo: fishCap.combo, h: fishCap.fountainH, w: fishCap.fountainW, c: fishCap.fountainCount, poolTotal: fishCap.poolTotal, poolActive: fishCap.poolActive } })
  );
  await js(`Math.random = window.__cmOrigRandom; delete window.__cmOrigRandom; true`);

  // ---------- 12. 刷新恢复：皮肤 / 功德 / 最高连击 / 音效 / 震动 ----------
  await sleep(720);
  await click('[data-cm-vibrate]');
  await sleep(60);
  const beforeReload = await readState();
  await t.goto('tools', 350);
  await t.goto('tool/cyber-muyu', 520);
  await waitRoot();
  const afterReload = await js(`({
    skin: document.querySelector('.mod-cm-root').dataset.skin,
    merits: document.querySelector('[data-cm-merits]').textContent,
    best: document.querySelector('[data-cm-best]').textContent,
    sound: document.querySelector('[data-cm-sound]').getAttribute('aria-pressed'),
    vibrate: document.querySelector('[data-cm-vibrate]').getAttribute('aria-pressed'),
    vibeLabel: document.querySelector('[data-cm-vibrate-label]').textContent,
    stored: JSON.parse(localStorage.getItem('mod-cyber-muyu-v1') || '{}')
  })`);
  check(
    '刷新恢复：大肥鱼皮肤、功德 / 最高连击、音效关、震动关全部从 mod-cyber-muyu-v1 恢复（兼容旧存档字段）',
    beforeReload.stored.vibrate === false
      && beforeReload.stored.sound === false
      && afterReload.skin === 'fatfish' && afterReload.merits === beforeReload.merits
      && afterReload.best === beforeReload.best && afterReload.sound === 'false'
      && afterReload.vibrate === 'false' && afterReload.vibeLabel === '震动 关'
      && afterReload.stored.vibrate === false && afterReload.stored.sound === false,
    JSON.stringify({ before: { merits: beforeReload.merits, best: beforeReload.best, stored: beforeReload.stored }, afterReload })
  );

  // ---------- 13. 手机与横屏布局 ----------
  const viewports = [
    [390, 844, '390'],
    [375, 667, '375'],
    [320, 568, '320'],
    [844, 390, 'landscape']
  ];
  const layoutResults = [];
  for (const [width, height, label] of viewports) {
    await t.setViewport(width, height, { mobile: width < 700, touch: true, dpr: 2 });
    await openFresh();
    const info = await js(`(() => {
      const root = document.querySelector('.mod-cm-root');
      const stage = root.querySelector('[data-cm-stage]');
      const sr = stage.getBoundingClientRect();
      const skins = [...root.querySelectorAll('[data-cm-skin-btn]')];
      const toggles = [...root.querySelectorAll('.mod-cm-toggle')];
      const draw = root.querySelector('[data-cm-draw]');
      const buttons = [...skins, ...toggles, draw];
      const rects = buttons.map((b) => {
        const r = b.getBoundingClientRect();
        const cs = getComputedStyle(b);
        return { text: b.textContent.replace(/\\s+/g, ' ').trim(), left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height, whiteSpace: cs.whiteSpace, scrollH: b.scrollHeight, clientH: b.clientHeight };
      });
      const figure = root.querySelector('.mod-cm-figure--woodfish').getBoundingClientRect();
      const fish = root.querySelector('.mod-cm-figure--fatfish').getBoundingClientRect();
      const hint = root.querySelector('.mod-cm-hint').getBoundingClientRect();
      return {
        docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        rootOverflow: root.scrollWidth - root.clientWidth,
        stage: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom, w: sr.width, h: sr.height },
        skins: rects.slice(0, 2), toggles: rects.slice(2, 5), draw: rects[5],
        rects,
        woodInside: figure.left >= sr.left - 1 && figure.right <= sr.right + 1 && figure.top >= sr.top - 1 && figure.bottom <= sr.bottom + 1,
        fishInside: fish.left >= sr.left - 1 && fish.right <= sr.right + 1 && fish.bottom <= sr.bottom + 1,
        hintInside: hint.left >= sr.left - 1 && hint.right <= sr.right + 1 && hint.bottom <= sr.bottom + 1 && hint.top >= sr.top,
        badgesDisplay: getComputedStyle(root.querySelector('.mod-cm-badges')).display
      };
    })()`);
    // interactively open fatfish and verify no clip / no overflow after switch
    await click('[data-cm-skin-btn="fatfish"]');
    await sleep(460);
    const fishInfo = await js(`(() => {
      const root = document.querySelector('.mod-cm-root');
      const sr = root.querySelector('[data-cm-stage]').getBoundingClientRect();
      const fish = root.querySelector('.mod-cm-figure--fatfish').getBoundingClientRect();
      return {
        fishInside: fish.left >= sr.left - 1 && fish.right <= sr.right + 1 && fish.top >= sr.top - 1 && fish.bottom <= sr.bottom + 1,
        fishW: fish.width, stageW: sr.width
      };
    })()`);
    layoutResults.push({ label, width, height, ...info, fishInfo });
  }
  const layoutOk = layoutResults.every((r) => r.docOverflow <= 1 && r.rootOverflow <= 1
    && r.stage.h >= 200 && r.stage.left >= -0.5 && r.stage.right <= r.width + 0.5
    && Math.abs(r.skins[0].w - r.skins[1].w) <= 1
    && r.rects.every((b) => b.h >= 44 && b.left >= -0.5 && b.right <= r.width + 0.5 && b.top >= -0.5 && b.whiteSpace === 'nowrap')
    && r.woodInside && r.hintInside && r.fishInfo.fishInside);
  check(
    '手机 390 / 375 / 320 与横屏 844×390：无横向溢出、模式按钮等宽不竖排、全部操作触控 ≥44px 不裁切、木鱼与大肥鱼主体及提示均在舞台内',
    layoutOk,
    JSON.stringify(layoutResults.map((r) => ({ label: r.label, overflow: [r.docOverflow, r.rootOverflow], stage: r.stage, skins: r.skins.map((s) => [s.w, s.h]), toggles: r.toggles.map((s) => [s.text, s.h]), drawH: r.draw.h, woodInside: r.woodInside, fishInside: r.fishInside, fishInfo: r.fishInfo })))
  );

  // 390 fatfish splash screenshot
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openFresh();
  await click('[data-cm-skin-btn="fatfish"]');
  await sleep(460);
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  for (let i = 0; i < 8; i += 1) await js(`document.querySelector('[data-cm-hit]').click(); true`);
  await sleep(250);
  const mobileSplash = await readState();
  check(
    '390 手机端大肥鱼连续 8 连击：水花正常上喷且受舞台限制，图与提示不溢出、池总量不超上限',
    mobileSplash.skin === 'fatfish' && mobileSplash.combo === '×8'
      && mobileSplash.fountainH > 0 && mobileSplash.fountainH <= CYBER_MUYU_CONFIG.fountainMaxHeight
      && mobileSplash.poolTotal <= CYBER_MUYU_CONFIG.maxParticles,
    JSON.stringify({ combo: mobileSplash.combo, h: mobileSplash.fountainH, w: mobileSplash.fountainW, pool: mobileSplash.poolTotal })
  );
  await js(`Math.random = window.__cmOrigRandom; delete window.__cmOrigRandom; true`);

  // ---------- 14. 减弱动效与离开清理 ----------
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(true);
  await openFresh();
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0.99; true`);
  const beforeReduced = await readState();
  await click('[data-cm-hit]');
  await sleep(180);
  const reduced = await readState();
  check(
    '减弱动效：敲击数值照常 +1，木槌 / 木鱼 / 涟漪 / 粒子 / 连击条均无动画对象，不生成波纹或粒子节点',
    Number(reduced.merits) === Number(beforeReduced.merits) + 1
      && reduced.malletAnimations === 0 && reduced.figureAnimations === 0
      && reduced.ripples === 0 && reduced.poolTotal === 0 && reduced.poolActive === 0
      && reduced.rootAnimations === 0,
    JSON.stringify({ before: beforeReduced.merits, reduced: { merits: reduced.merits, mallet: reduced.malletAnimations, figure: reduced.figureAnimations, ripples: reduced.ripples, pool: reduced.poolTotal, anims: reduced.rootAnimations } })
  );
  await js(`Math.random = window.__cmOrigRandom; delete window.__cmOrigRandom; true`);
  await t.setReducedMotion(false);

  // route cleanup while animations / timers exist
  await openFresh();
  await click('[data-cm-sound]');
  await js(`window.__cmOrigRandom = Math.random; Math.random = () => 0; true`);
  await click('[data-cm-skin-btn="fatfish"]');
  await sleep(80);
  await clickHit(4, 50);
  await sleep(60);
  await t.goto('tools', 420);
  await sleep(220);
  const cleanup = await js(`({
    root: Boolean(document.querySelector('.mod-cm-root')),
    particles: document.querySelectorAll('.mod-cm-particle').length,
    ripples: document.querySelectorAll('.mod-cm-ripple').length
  })`);
  check(
    '路由清理：粒子 / 暴击 / 定时器运行中切回工具箱后，木鱼 DOM、粒子与波纹全部移除且无报错',
    !cleanup.root && cleanup.particles === 0 && cleanup.ripples === 0
      && t.runtimeErrors.filter((e) => !/ipwho\.is|weather/i.test(e)).length === 0,
    JSON.stringify({ cleanup, errors: t.runtimeErrors })
  );

  // ---------- 15. 验收截图（冻结虚拟计时器 + 暂停 WAAPI，截到真实瞬间） ----------
  const installFrozenClock = () => js(`(() => {
    if (window.__vtReal) window.setTimeout = window.__vtReal;
    const real = window.setTimeout.bind(window);
    window.__vtReal = real;
    let seq = 600000;
    let now = 0;
    const list = [];
    window.setTimeout = function(fn, ms = 0, ...args) {
      const delay = Math.max(0, Number(ms) || 0);
      const task = { id: seq++, fn, args, due: now + delay };
      list.push(task);
      return task.id;
    };
    window.__vt = {
      advance(target) {
        let guard = 0;
        while (guard++ < 2000) {
          list.sort((a, b) => a.due - b.due);
          const idx = list.findIndex((task) => task.due <= target);
          if (idx < 0) break;
          const [task] = list.splice(idx, 1);
          now = task.due;
          try { task.fn(...task.args); } catch (err) { console.error(err); }
        }
        now = target;
        return list.length;
      }
    };
    return true;
  })()`);
  const releaseFrozenClock = () => js(`(() => { if (window.__vtReal) window.setTimeout = window.__vtReal; delete window.__vt; delete window.__vtReal; return true; })()`);
  const pauseAnimationsAt = async (ms) => {
    // 先暂停并等暂停落定，再把暂停态时间拨到目标毫秒；最后等一帧提交。
    await js(`document.getAnimations().forEach((anim) => { try { anim.pause(); } catch {} }); true`);
    await js(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
    const n = await js(`(() => {
      let count = 0;
      document.getAnimations().forEach((anim) => {
        try {
          const timing = anim.effect && anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null;
          const duration = timing && Number.isFinite(timing.duration) ? timing.duration : 0;
          anim.currentTime = duration > 0 ? Math.min(${ms}, duration * 0.92) : ${ms};
          count += 1;
        } catch {}
      });
      return count;
    })()`);
    await js(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
    return n;
  };
  const scrollToModuleTop = () => js(`(() => { const root = document.querySelector('.mod-cm-root'); if (root) window.scrollTo(0, Math.max(0, root.getBoundingClientRect().top + window.scrollY - 18)); return true; })()`);
  const frozenShot = async (name) => { await sleep(180); await t.shot(name); shotSaved.push(name); };
  const installVariedRandom = (critOnce = false) => js(`(() => {
    window.__vtPrevRandom = Math.random;
    let n = 0;
    Math.random = () => {
      n += 1;
      if (${critOnce ? 'true' : 'false'} && n === 1) return 0;
      return 0.15 + ((n * 37 + 11) % 83) / 100 * 0.85;
    };
    return true;
  })()`);
  const restoreRandom = () => js(`if (window.__vtPrevRandom) { Math.random = window.__vtPrevRandom; delete window.__vtPrevRandom; } true`);
  const shotSaved = [];

  // 15.1 桌面木鱼待机
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(false);
  await openFresh();
  await scrollToModuleTop();
  await sleep(80);
  await t.shot('cm-woodfish-idle-desktop.png');
  shotSaved.push('cm-woodfish-idle-desktop.png');

  // 15.1b 桌面木鱼普通敲击接触瞬间（槌头落点 + 挤压 + 涟漪粒子）
  await openFresh();
  await scrollToModuleTop();
  await installFrozenClock();
  await installVariedRandom(false);
  await js(`document.querySelector('[data-cm-hit]').click(); window.__vt.advance(118); true`);
  await restoreRandom();
  await pauseAnimationsAt(118);
  await frozenShot('cm-woodfish-contact-desktop.png');
  await releaseFrozenClock();

  // 15.2 桌面木鱼 4 连击暴击
  await openFresh();
  await scrollToModuleTop();
  await installFrozenClock();
  await installVariedRandom(false);
  await js(`for (let i = 0; i < 3; i += 1) document.querySelector('[data-cm-hit]').click(); true`);
  await js(`window.__vt.advance(80); true`);
  await installVariedRandom(true);
  await js(`document.querySelector('[data-cm-hit]').click(); window.__vt.advance(205); true`);
  await restoreRandom();
  await pauseAnimationsAt(205);
  await frozenShot('cm-woodfish-crit-desktop.png');
  await releaseFrozenClock();

  // 15.3 桌面大肥鱼暴击金柱 / 彩虹
  await openFresh();
  await scrollToModuleTop();
  await js(`document.querySelector('[data-cm-skin-btn="fatfish"]').click(); true`);
  await sleep(470);
  await installFrozenClock();
  await installVariedRandom(false);
  await js(`for (let i = 0; i < 3; i += 1) document.querySelector('[data-cm-hit]').click(); true`);
  await js(`window.__vt.advance(70); true`);
  await installVariedRandom(true);
  await js(`document.querySelector('[data-cm-hit]').click(); window.__vt.advance(300); true`);
  await restoreRandom();
  await pauseAnimationsAt(300);
  await frozenShot('cm-fatfish-crit-desktop.png');
  await releaseFrozenClock();

  // 15.4 390 木鱼待机
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openFresh();
  await t.shot('cm-woodfish-390.png');
  shotSaved.push('cm-woodfish-390.png');

  // 15.5 390 大肥鱼 8 连击水花喷泉
  await openFresh();
  await js(`document.querySelector('[data-cm-skin-btn="fatfish"]').click(); true`);
  await sleep(470);
  await installFrozenClock();
  await installVariedRandom(false);
  await js(`const b = document.querySelector('[data-cm-hit]'); for (let i = 0; i < 8; i += 1) b.click(); window.__vt.advance(255); true`);
  await restoreRandom();
  await pauseAnimationsAt(255);
  await frozenShot('cm-fatfish-splash-390.png');
  await releaseFrozenClock();

  // 15.6 320 大肥鱼 5 连击水花
  await t.setViewport(320, 568, { mobile: true, touch: true, dpr: 2 });
  await openFresh();
  await js(`document.querySelector('[data-cm-skin-btn="fatfish"]').click(); true`);
  await sleep(470);
  await installFrozenClock();
  await installVariedRandom(false);
  await js(`const b = document.querySelector('[data-cm-hit]'); for (let i = 0; i < 5; i += 1) b.click(); window.__vt.advance(235); true`);
  await restoreRandom();
  await pauseAnimationsAt(235);
  await frozenShot('cm-fatfish-320.png');
  await releaseFrozenClock();

  // 15.7 横屏 844×390 大肥鱼 5 连击水花
  await t.setViewport(844, 390, { mobile: false, touch: true, dpr: 2 });
  await openFresh();
  await js(`document.querySelector('[data-cm-skin-btn="fatfish"]').click(); true`);
  await sleep(470);
  await installFrozenClock();
  await installVariedRandom(false);
  await js(`const b = document.querySelector('[data-cm-hit]'); for (let i = 0; i < 5; i += 1) b.click(); window.__vt.advance(235); true`);
  await restoreRandom();
  await pauseAnimationsAt(235);
  await frozenShot('cm-fatfish-landscape.png');
  await releaseFrozenClock();

  // 15.8 320 木鱼待机（末尾补充，方便核对窄屏模式按钮）
  await t.setViewport(320, 568, { mobile: true, touch: true, dpr: 2 });
  await openFresh();
  await t.shot('cm-woodfish-320.png');
  shotSaved.push('cm-woodfish-320.png');

  console.log('SHOTS ' + shotSaved.join(', '));

  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error('TEST ERROR', error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);
