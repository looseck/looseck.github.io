/**
 * 霓虹钓手（v4 视觉与交互统一）回归：
 * - 顶部终端 HUD：金币像素硬币 / LV 经验分段条 / 潮汐 / 钓点按钮 / 44px 音效震动方形按钮，压缩两行
 * - 底部三键：统一终端切角按钮、主按钮文案（待机 / 角力）、不换行、≥44px
 * - 钓点选择弹框：全屏遮罩、点空白只关闭、锁定态、等级选择、HUD 同步、滚动隔离
 * - 舞台提示：首次进入角落徽章，2.6s 自动收起为小图标，操作时恢复
 * - 角力轨道 / 双菱形滑块 / 残影 / 蓝红分段拔河条 / GREAT 与 MISS 反馈
 * - 图鉴终端 tab、不透明抽屉、关闭按钮 HUD 风格、收集计数
 * - 320/375/390 竖屏 + 844×390 横屏布局，无溢出无换行；路由退出清理浮层与定时器
 * 运行：node tests/cyber-fishing-hud-ui.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'cyber-fishing-hud-ui' });
const HOOK = `document.querySelector('.mod-cf')?.__cyberFishing`;
const STORE_KEY = 'mod-cyber-fishing-records-v1';
let code = 0;

try {
  const { js, check, waitFor, sleep } = t;

  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('games', 380);
  await t.goto('game/cyber-fishing', 520);
  await waitFor(`Boolean(${HOOK})`, 8000);
  await sleep(160);

  /* =====================================================================
     一、顶部终端 HUD
     ===================================================================== */
  const hud = await js(`(async () => {
    const q = (s) => document.querySelector(s);
    const top = q('.mod-cf-top');
    const rect = (el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, left: r.left, right: r.right }; };
    const slots = [...top.querySelectorAll('.mod-cf-slot')];
    const icons = [...top.querySelectorAll('.mod-cf-icon')];
    const metaKids = [...top.querySelectorAll('.mod-cf-hudrow.is-meta > *')].map(rect);
    const ctlKids = [...top.querySelectorAll('.mod-cf-hudrow.is-ctl > *')].map(rect);
    const onColor = getComputedStyle(icons[0]).color;
    const onBorder = getComputedStyle(icons[0]).borderTopColor;
    icons[0].click(); icons[1].click();
    await new Promise((r) => setTimeout(r, 220));
    const offColor = getComputedStyle(icons[0]).color;
    const offBorder = getComputedStyle(icons[0]).borderTopColor;
    const pressedOff = icons.map((b) => b.getAttribute('aria-pressed')).join(',');
    const offSlash = getComputedStyle(icons[0].querySelector('.mod-cf-ico-slash')).opacity;
    icons[0].click(); icons[1].click();
    await new Promise((r) => setTimeout(r, 220));
    const onSlash = getComputedStyle(icons[0].querySelector('.mod-cf-ico-slash')).opacity;
    const onWave = getComputedStyle(icons[0].querySelector('.mod-cf-ico-wave')).opacity;
    return {
      topH: rect(top).h, metaH: rect(q('.mod-cf-hudrow.is-meta')).h, ctlH: rect(q('.mod-cf-hudrow.is-ctl')).h,
      slots: slots.length, slotTexts: slots.map((s) => s.textContent.replace(/\\s+/g, ' ').trim()),
      slotSvgs: Boolean(slots[0].querySelector('svg')) && Boolean(slots[2].querySelector('svg')) && !slots[1].querySelector('svg'),
      levelText: q('.mod-cf-lv').textContent, xpText: q('[data-xptext]').textContent,
      xpImg: getComputedStyle(q('.mod-cf-xpbar i')).backgroundImage,
      xpW: parseFloat(q('[data-xpfill]').style.width),
      tide: q('[data-tidetext]').textContent,
      spot: { name: q('[data-spotname]').textContent, depth: q('[data-spotdepth]').textContent, ...rect(q('[data-spot-cycle]')) },
      icons: icons.map((b) => ({ tag: b.querySelector('.mod-cf-icon-tag').textContent, ...rect(b), pressed: b.getAttribute('aria-pressed') })),
      onColor, offColor, onBorder, offBorder, pressedOff, offSlash, onSlash, onWave,
      metaTops: metaKids.map((k) => Math.round(k.top)),
      ctlTops: ctlKids.map((k) => Math.round(k.top)),
      topSW: top.scrollWidth, topCW: top.clientWidth,
      emoji: /[\\u{1F300}-\\u{1FAFF}]/u.test(top.textContent),
      imgCount: top.querySelectorAll('img').length,
      hudFont: getComputedStyle(top).fontFamily
    };
  })()`);
  check('顶部 HUD 压缩两行：20px 状态行 + 44px 控制行，总高 66px，三个槽位含像素硬币 / LV 徽章 / 分段经验条 / 潮汐',
    hud.topH >= 64 && hud.topH <= 68 && hud.metaH === 20 && hud.ctlH === 44
      && hud.slots === 3 && hud.slotSvgs === true
      && hud.slotTexts[0] === '0' && /^LV\.1$/.test(hud.levelText) && hud.xpText === '0/40'
      && hud.xpImg.includes('repeating-linear-gradient') && hud.xpW === 0
      && /^平潮 \d+s$/.test(hud.tide) && hud.emoji === false && hud.imgCount === 0
      && hud.topSW <= hud.topCW + 1,
    JSON.stringify({ h: hud.topH, slots: hud.slotTexts, level: hud.levelText, xp: hud.xpText, tide: hud.tide }));
  check('顶部 HUD 同行不换行：状态槽同顶对齐，钓点 / 音效 / 震动控制行同高且不溢出不重叠',
    new Set(hud.metaTops).size === 1 && new Set(hud.ctlTops).size === 1
      && hud.metaTops[0] <= hud.ctlTops[0]
      && hud.spot.h >= 44 && hud.spot.w > 180 && hud.spot.name === '霓虹港湾' && hud.spot.depth === '浅水'
      && hud.icons.length === 2 && hud.icons.every((i) => i.w >= 44 && i.h >= 44 && i.tag && i.pressed === 'true')
      && hud.spot.right <= hud.icons[0].left + 1,
    JSON.stringify({ metaTops: hud.metaTops, ctlTops: hud.ctlTops, spot: hud.spot, icons: hud.icons }));
  check('音效 / 震动按钮：开启亮青薄荷、关闭低饱和灰，aria-pressed 同步且状态灯波束/斜线切换',
    hud.onColor !== hud.offColor && hud.onBorder !== hud.offBorder && hud.pressedOff === 'false,false'
      && parseFloat(hud.offSlash) > 0.5 && parseFloat(hud.onSlash) < 0.1 && parseFloat(hud.onWave) > 0.9,
    JSON.stringify({ onColor: hud.onColor, offColor: hud.offColor, offSlash: hud.offSlash, onSlash: hud.onSlash }));

  /* =====================================================================
     二、舞台提示折叠 + 底部三键
     ===================================================================== */
  const hintStart = await js(`(() => {
    const hudEl = document.querySelector('.mod-cf-hud');
    const h = document.querySelector('[data-hint]');
    const stage = document.querySelector('.mod-cf-stage').getBoundingClientRect();
    const rect = h.getBoundingClientRect();
    return { away: hudEl.classList.contains('is-away'), text: h.textContent, w: rect.width, left: rect.left - stage.left, fs: getComputedStyle(h).fontSize, maxW: getComputedStyle(h).maxWidth };
  })()`);
  await sleep(2850);
  const hintAway = await js(`(() => {
    const hudEl = document.querySelector('.mod-cf-hud');
    const h = document.querySelector('[data-hint]');
    const cs = getComputedStyle(h);
    return { away: hudEl.classList.contains('is-away'), maxW: cs.maxWidth, opacity: cs.opacity, mark: getComputedStyle(document.querySelector('.mod-cf-hud-mark')).opacity };
  })()`);
  check('舞台提示改为角落小型终端徽章，首次进入约 2.6 秒后自动收起为小状态灯',
    hintStart.away === false && hintStart.text.length > 0 && hintStart.left >= 0 && hintStart.left < 24
      && parseFloat(hintStart.fs) <= 10 && hintStart.w < 320
      && hintAway.away === true && hintAway.maxW === '0px' && parseFloat(hintAway.opacity) === 0 && parseFloat(hintAway.mark) > 0.3,
    JSON.stringify({ start: hintStart, away: hintAway }));

  const bottom = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const btns = [...document.querySelectorAll('.mod-cf-bottom button')];
    return {
      labels: btns.map((b) => b.querySelector('b').textContent),
      subs: btns.map((b) => b.querySelector('em').textContent),
      h: btns.map((b) => b.getBoundingClientRect().height),
      w: btns.map((b) => b.getBoundingClientRect().width),
      radius: btns.map((b) => getComputedStyle(b).borderTopLeftRadius),
      clip: btns.map((b) => getComputedStyle(b).clipPath),
      bgImg: getComputedStyle(btns[0]).backgroundImage,
      castBg: getComputedStyle(btns[0]).backgroundColor,
      subNowrap: btns.map((b) => getComputedStyle(b.querySelector('em')).whiteSpace),
      subOverflow: btns.map((b) => b.querySelector('em').scrollWidth - b.querySelector('em').clientWidth),
      btnOverflow: btns.map((b) => b.scrollWidth - b.clientWidth),
      svgIcons: btns.map((b) => b.querySelectorAll('.mod-cf-btn-ico svg').length),
      nos: btns.map((b) => b.querySelector('.mod-cf-btn-no').textContent),
      aria: btns.map((b) => b.getAttribute('aria-label')),
      font: getComputedStyle(btns[0]).fontFamily,
      safePad: getComputedStyle(q('.mod-cf-bottom')).paddingBottom
    };
  })()`);
  check('底部三按钮同排等高 ≥56px：终端切角样式（2px 圆角 + polygon 切角 + 纯色底）、不用胶囊渐变',
    bottom.labels.join(',') === '抛竿,钓鱼竿,图鉴'
      && bottom.h.every((v) => v >= 56) && Math.max(...bottom.h) - Math.min(...bottom.h) < 1
      && bottom.w.every((v) => v >= 44)
      && bottom.radius.every((v) => v === '2px') && bottom.clip.every((v) => v.includes('polygon('))
      && bottom.bgImg === 'none' && bottom.svgIcons.join(',') === '1,1,1' && bottom.nos.join(',') === '01,02,03'
      && bottom.subNowrap.every((v) => v === 'nowrap')
      && bottom.subOverflow.every((v) => v <= 1) && bottom.btnOverflow.every((v) => v <= 1)
      && Boolean(bottom.safePad),
    JSON.stringify({ h: bottom.h, radius: bottom.radius, sub: bottom.subs, overflow: bottom.subOverflow }));
  check('底部按钮副文案：待机「按住蓄力 · 松手抛竿」、当前竿名、图鉴计数 0/36，且不带 emoji',
    bottom.subs[0] === '按住蓄力 · 松手抛竿' && bottom.subs[1] === '基础像素竿' && bottom.subs[2] === '0/36'
      && !/[\u{1F300}-\u{1FAFF}]/u.test(bottom.labels.join('') + bottom.subs.join('')),
    bottom.subs.join(' | '));

  // 操作重置提示折叠，再进入角力
  await js(`(() => { const h = ${HOOK}; h.press(); h.tick(950, 16); h.release(); h.tick(600, 16); h.forceCatch('rare', 'cobalt-marlin'); h.tick(16, 16); return h.snapshot().phase; })()`);
  await sleep(60);
  const reelingUi = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const cast = q('[data-action="cast"]');
    return {
      phase: ${HOOK}.snapshot().phase,
      away: q('.mod-cf-hud').classList.contains('is-away'),
      label: q('[data-castlabel]').textContent,
      sub: q('[data-castsub]').textContent,
      reelingClass: cast.classList.contains('is-reeling'),
      castH: cast.getBoundingClientRect().height,
      subOverflow: q('[data-castsub]').scrollWidth - q('[data-castsub]').clientWidth,
      soundTag: q('[data-sound] .mod-cf-icon-tag').textContent
    };
  })()`);
  check('角力时主按钮切「收线」+ 副文案「点判定区 / 空格」，高度不变、不挤压舞台；提示重新出现',
    reelingUi.phase === 'reeling' && reelingUi.label === '收线' && reelingUi.sub === '点判定区 / 空格'
      && reelingUi.reelingClass === true && reelingUi.castH >= 56 && reelingUi.subOverflow <= 1 && reelingUi.away === false,
    JSON.stringify(reelingUi));

  /* =====================================================================
     三、中鱼角力：声呐轨道 / 双菱形滑块 / 残影 / 拔河条 / 判定反馈
     ===================================================================== */
  const tug = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const tugEl = q('[data-tug]');
    const track = q('[data-track]');
    const slider = q('[data-slider]');
    const pull = q('[data-pull]');
    const zones = [...document.querySelectorAll('.mod-cf-zone')];
    const stage = q('.mod-cf-stage').getBoundingClientRect();
    const tur = tugEl.getBoundingClientRect();
    const tcs = getComputedStyle(track);
    const scs = getComputedStyle(slider);
    const pcs = getComputedStyle(pull);
    const blue = q('.mod-cf-pull-side.is-blue');
    const red = q('.mod-cf-pull-side.is-red');
    const trail = q('.mod-cf-slider-trail');
    return {
      zoneCount: zones.length,
      zoneBg: zones.map((z) => getComputedStyle(z).backgroundColor),
      zoneBorder: zones.map((z) => getComputedStyle(z).borderTopStyle + '|' + getComputedStyle(z).borderLeftStyle),
      greatBefore: getComputedStyle(zones[2], '::before').content,
      trackH: track.getBoundingClientRect().height,
      trackW: track.getBoundingClientRect().width,
      trackBg: tcs.backgroundColor,
      trackImg: tcs.backgroundImage,
      trackRadius: tcs.borderTopLeftRadius,
      trackBorder: tcs.borderTopColor,
      sliderW: parseFloat(scs.width),
      sliderH: parseFloat(scs.height),
      sliderTransform: scs.transform,
      sliderBorder: scs.borderTopColor,
      sliderShadow: scs.boxShadow,
      sliderAfter: getComputedStyle(slider, '::after').content,
      trailExists: Boolean(trail),
      trailImg: trail ? getComputedStyle(trail).backgroundImage : '',
      patternLabel: tugEl.dataset.patternLabel,
      patternCss: getComputedStyle(tugEl, '::before').content,
      dir: track.dataset.dir,
      pullH: parseFloat(pcs.height),
      blueH: parseFloat(getComputedStyle(blue).height),
      redH: parseFloat(getComputedStyle(red).height),
      blueBg: getComputedStyle(blue.querySelector('i')).backgroundColor,
      blueImg: getComputedStyle(blue.querySelector('i')).backgroundImage,
      redBg: getComputedStyle(red.querySelector('i')).backgroundColor,
      redImg: getComputedStyle(red.querySelector('i')).backgroundImage,
      vs: q('.mod-cf-vs').textContent,
      noReelBtn: !q('.mod-cf-reel-btn, [data-action="reel"]'),
      inside: tur.top > stage.top + stage.height * 0.5 && tur.bottom <= stage.bottom + 1,
      blueW: q('[data-bluefill]').style.width,
      redW: q('[data-redfill]').style.width
    };
  })()`);
  check('角力轨道：18px 半透明深色终端声呐条（细青描边 + 刻度/扫描线 + 2px 直角），不盖住舞台上半部',
    tug.zoneCount === 3 && tug.trackH >= 18 && tug.trackH <= 20 && tug.trackW > 300
      && /^rgba\(3, 11, 20, 0\.7/.test(tug.trackBg) && tug.trackImg.includes('repeating-linear-gradient')
      && tug.trackRadius === '2px' && /91, 231, 255/.test(tug.trackBorder) && tug.inside === true,
    JSON.stringify({ h: tug.trackH, bg: tug.trackBg, border: tug.trackBorder, inside: tug.inside }));
  check('判定区分层：OK 低饱和灰蓝 / GOOD 薄荷青半透明 / GREAT 暖金核心菱形括号，三层颜色与样式不同',
    new Set(tug.zoneBg).size === 3
      && tug.zoneBg.every((c) => /^rgba\(/.test(c))
      && tug.zoneBg.every((c) => Number(c.split(',').pop().replace(')', '')) < 1)
      && tug.zoneBorder[0] !== tug.zoneBorder[1] && tug.zoneBorder[1] !== 'none|none'
      && tug.greatBefore !== 'none' && tug.greatBefore !== '',
    JSON.stringify({ bg: tug.zoneBg, border: tug.zoneBorder, before: tug.greatBefore }));
  check('滑块为赛博双菱形准星（14px 旋转 45° + 内层亮芯 + 克制描边），带像素虚线残影与节奏标签',
    tug.sliderW === 14 && tug.sliderH === 14 && tug.sliderTransform !== 'none'
      && /91, 231, 255/.test(tug.sliderBorder) && tug.sliderShadow !== 'none'
      && tug.sliderAfter !== 'none' && tug.trailExists === true && tug.trailImg.includes('repeating-linear-gradient')
      && ['匀速', '越滚越快', '阶梯跳格', '折返假动作', '闪现停顿', '沉重'].includes(tug.patternLabel)
      && tug.patternCss !== 'none' && ['left', 'right'].includes(tug.dir),
    JSON.stringify({ transform: tug.sliderTransform, border: tug.sliderBorder, pattern: tug.patternLabel, dir: tug.dir }));
  check('蓝红拔河条：8px 细像素分段条，左蓝青 / 右珊瑚红、中间 VS，初始蓝 0 / 红 5%，无右下独立收线按钮',
    tug.pullH <= 12 && tug.blueH === 8 && tug.redH === 8 && tug.blueH === tug.redH
      && /91, 231, 255/.test(tug.blueBg) && /255, 92, 122/.test(tug.redBg)
      && tug.blueImg.includes('repeating-linear-gradient') && tug.redImg.includes('repeating-linear-gradient')
      && tug.vs === 'VS' && tug.noReelBtn === true && tug.blueW === '0%' && tug.redW === '5%',
    JSON.stringify({ pullH: tug.pullH, blueH: tug.blueH, redH: tug.redH, blue: tug.blueBg, red: tug.redBg, blueImg: tug.blueImg.slice(0, 40), redImg: tug.redImg.slice(0, 40), vs: tug.vs, noReelBtn: tug.noReelBtn, blueW: tug.blueW, redW: tug.redW }));

  await js(`(() => { const h = ${HOOK}; h.setSliderPos(0.5); h.tick(16, 16); h.press(); return null; })()`);
  const hit = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const pop = q('[data-pop]');
    return {
      text: pop.textContent, hidden: pop.hidden, cls: pop.className, left: pop.style.left,
      popRadius: getComputedStyle(pop).borderTopLeftRadius,
      hit: q('[data-tug]').classList.contains('is-hit'),
      miss: q('[data-tug]').classList.contains('is-miss'),
      blueW: q('[data-bluefill]').style.width,
      blueAnim: getComputedStyle(q('.mod-cf-pull-side.is-blue')).animationName
    };
  })()`);
  check('GREAT 判定：滑块附近弹出终端像素飘字 + 蓝条脉冲增长，不全屏闪白',
    hit.hidden === false && hit.text === 'GREAT!' && hit.cls.includes('is-great')
      && parseFloat(hit.left) >= 40 && parseFloat(hit.left) <= 60 && hit.popRadius === '2px'
      && hit.hit === true && hit.miss === false && parseFloat(hit.blueW) > 0 && hit.blueAnim !== 'none',
    JSON.stringify(hit));
  await sleep(280);
  const hitCleared = await js(`document.querySelector('[data-tug]').classList.contains('is-hit')`);
  check('GREAT 命中脉冲在 240ms 后自动清除，不残留状态类', hitCleared === false);

  // 换成匀速鱼测 MISS 反馈，避免越滚越快干扰
  await js(`(() => { const h = ${HOOK}; h.forceCatch('common', 'neon-clown', 'steady'); h.tick(16, 16); h.setSliderPos(0.02); h.tick(16, 16); h.press(); return null; })()`);
  await sleep(70);
  const miss = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const pop = q('[data-pop]');
    return {
      text: pop.textContent, hidden: pop.hidden, cls: pop.className, left: pop.style.left,
      miss: q('[data-tug]').classList.contains('is-miss'),
      redOpacity: getComputedStyle(q('.mod-cf-pull-side.is-red')).opacity,
      fullWhite: Boolean(q('.mod-cf-flash-white, .mod-cf-screen-white'))
    };
  })()`);
  check('MISS 判定：飘字靠近滑块 + 红条闪一下变暗，无全屏白闪元素',
    miss.hidden === false && miss.cls.includes('is-miss') && /MISS|鱼发力/.test(miss.text)
      && parseFloat(miss.left) <= 35 && miss.miss === true && parseFloat(miss.redOpacity) < 0.8 && miss.fullWhite === false,
    JSON.stringify(miss));
  await sleep(280);
  const missCleared = await js(`document.querySelector('[data-tug]').classList.contains('is-miss')`);
  check('MISS 红条闪烁 220ms 后自动恢复', missCleared === false);

  // 完成这一竿解锁图鉴计数
  await js(`(() => {
    const h = ${HOOK};
    for (let i = 0; i < 30 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.tick(16, 16); h.press(); }
    h.tick(700, 20);
    return h.snapshot().phase;
  })()`);
  const resultState = await js(`(() => { const h = ${HOOK}; return { phase: h.snapshot().phase, dex: h.snapshot().dexLabel, stored: JSON.parse(localStorage.getItem(${JSON.stringify(STORE_KEY)})) }; })()`);
  check('角力判定逻辑保持：蓝满自动进入结算并解锁图鉴计数 1/36、写入存档',
    resultState.phase === 'result' && resultState.dex === '1/36' && Object.keys(resultState.stored.dex).length === 1,
    JSON.stringify({ phase: resultState.phase, dex: resultState.dex }));
  await js(`(() => { const h = ${HOOK}; h.tick(900, 20); h.press(); h.tick(40, 16); return h.snapshot().phase; })()`);
  const backReady = await js(`(() => ({ phase: ${HOOK}.snapshot().phase, label: document.querySelector('[data-castlabel]').textContent, sub: document.querySelector('[data-castsub]').textContent, dex: document.querySelector('[data-dexcount]').textContent }))()`);
  check('结算 600ms 防误触冷却后回到待机：主按钮恢复「抛竿」与待机副文案，图鉴计数 1/36',
    backReady.phase === 'ready' && backReady.label === '抛竿' && backReady.sub === '按住蓄力 · 松手抛竿' && backReady.dex === '1/36',
    JSON.stringify(backReady));

  /* =====================================================================
     四、图鉴面板 / 终端分段 tab / 关闭按钮
     ===================================================================== */
  const codexOpenFlash = await js(`(() => {
    const h = ${HOOK};
    h.openCodex(false);
    const btn = document.querySelector('[data-action="codex"]');
    btn.click();
    const sheet = document.querySelector('[data-sheet]');
    const cs = getComputedStyle(sheet);
    const drawer = sheet.querySelector('.mod-cf-drawer');
    const dcs = getComputedStyle(drawer);
    return {
      open: sheet.classList.contains('is-open'), op: cs.opacity, vis: cs.visibility, pe: cs.pointerEvents,
      trans: cs.transitionDuration, outline: dcs.outlineStyle, anim: dcs.animationName,
      cards: sheet.querySelectorAll('.mod-cf-dexitem').length
    };
  })()`);
  check('图鉴打开即实底不闪烁：is-open 同一帧 opacity=1 / visibility=visible、无整层淡入过渡，面板无焦点描边，卡片已就绪',
    codexOpenFlash.open === true && codexOpenFlash.op === '1' && codexOpenFlash.vis === 'visible'
      && codexOpenFlash.pe === 'auto' && codexOpenFlash.trans === '0s'
      && codexOpenFlash.outline === 'none' && codexOpenFlash.anim === 'mod-cf-sheet-in'
      && codexOpenFlash.cards === 24,
    JSON.stringify(codexOpenFlash));
  await js(`(() => { ${HOOK}.openCodex(false); return true; })()`);
  await sleep(240);
  await js(`(() => { const h = ${HOOK}; h.openCodex(true, 'fish'); return true; })()`);
  await sleep(320);
  const codexUi = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const sheet = q('[data-sheet]');
    const drawer = sheet.querySelector('.mod-cf-drawer');
    const tabs = [...sheet.querySelectorAll('[data-tab]')];
    const fish = tabs.find((b) => b.dataset.tab === 'fish');
    const junk = tabs.find((b) => b.dataset.tab === 'junk');
    const close = sheet.querySelector('[data-close-sheet]');
    const cr = close.getBoundingClientRect();
    const dcs = getComputedStyle(drawer);
    const fcs = getComputedStyle(fish);
    const jcs = getComputedStyle(junk);
    return {
      tabBarDisplay: getComputedStyle(sheet.querySelector('.mod-cf-tabs')).display,
      tabBarCols: getComputedStyle(sheet.querySelector('.mod-cf-tabs')).gridTemplateColumns.split(' ').length,
      tabH: tabs.map((b) => b.getBoundingClientRect().height),
      tabRadius: tabs.map((b) => getComputedStyle(b).borderTopLeftRadius),
      tabClip: tabs.map((b) => getComputedStyle(b).clipPath),
      selected: tabs.map((b) => b.getAttribute('aria-selected')),
      fish: { bg: fcs.backgroundColor, border: fcs.borderTopColor, shadow: fcs.boxShadow, text: fish.textContent.replace(/\\s+/g, ' ').trim() },
      junk: { bg: jcs.backgroundColor, border: jcs.borderTopColor, text: junk.textContent.replace(/\\s+/g, ' ').trim() },
      close: { w: cr.width, h: cr.height, radius: getComputedStyle(close).borderTopLeftRadius, clip: getComputedStyle(close).clipPath, svg: Boolean(close.querySelector('svg')), text: close.textContent.trim() },
      drawerBg: dcs.backgroundImage, drawerOp: dcs.opacity, drawerDisplay: dcs.display, drawerDir: dcs.flexDirection, drawerOverflow: dcs.overflow,
      drawerHasRgba: /rgba\\(/.test(dcs.backgroundImage),
      title: sheet.querySelector('.mod-cf-drawer-title').textContent.replace(/\\s+/g, ' ').trim(),
      maskBg: getComputedStyle(sheet.querySelector('.mod-cf-mask')).backgroundColor,
      cards: sheet.querySelectorAll('.mod-cf-dexitem').length
    };
  })()`);
  check('图鉴面板：不透明 hex 深色实底、标题格式不变、关闭按钮为 44×44 切角 HUD 风格 SVG',
    codexUi.drawerBg.includes('linear-gradient') && codexUi.drawerHasRgba === false && codexUi.drawerOp === '1'
      && codexUi.drawerDisplay === 'flex' && codexUi.drawerDir === 'column' && codexUi.drawerOverflow === 'hidden'
      && codexUi.title === '图鉴 1/36' && /^rgb\(2, 7, 15\)$/.test(codexUi.maskBg)
      && codexUi.close.w >= 44 && codexUi.close.h >= 44 && codexUi.close.radius === '2px' && codexUi.close.clip.includes('polygon(')
      && codexUi.close.svg === true && codexUi.close.text === '',
    JSON.stringify({ title: codexUi.title, close: codexUi.close, bg: codexUi.drawerBg }));
  check('图鉴分类 tab：两列等分终端分段按钮（2px 直角切角、非胶囊），选中亮青描边/底色、未选深色描边，含收集计数',
    codexUi.tabBarDisplay === 'grid' && codexUi.tabBarCols === 2
      && codexUi.tabH.every((h) => h >= 40) && codexUi.tabRadius.every((r) => r === '2px') && codexUi.tabClip.every((c) => c.includes('polygon('))
      && codexUi.selected.join(',') === 'true,false'
      && codexUi.fish.bg !== codexUi.junk.bg && codexUi.fish.border !== codexUi.junk.border && codexUi.fish.shadow.includes('inset')
      && codexUi.fish.text === '鱼1/24' && codexUi.junk.text === '电子垃圾0/12'
      && codexUi.cards === 24,
    JSON.stringify({ fish: codexUi.fish, junk: codexUi.junk, radii: codexUi.tabRadius }));
  await js(`(() => { document.querySelector('[data-tab="junk"]').click(); return true; })()`);
  await sleep(120);
  const junkTab = await js(`(() => ({ selected: [...document.querySelectorAll('[data-tab]')].map((b) => b.getAttribute('aria-selected')), count: document.querySelectorAll('.mod-cf-dexitem').length, cardsH: [...new Set([...document.querySelectorAll('.mod-cf-dexitem')].map((c) => Math.round(c.getBoundingClientRect().height)))], heading: document.querySelector('[data-dexprogress]').textContent }))()`);
  check('切到「电子垃圾」：tab 选中态切换、12 张卡片与鱼图鉴同高 144px、进度仍 1/36',
    junkTab.selected.join(',') === 'false,true' && junkTab.count === 12 && junkTab.cardsH.length === 1 && junkTab.cardsH[0] === 144 && junkTab.heading === '1/36',
    JSON.stringify(junkTab));
  await js(`(() => { const h = ${HOOK}; h.openCodex(false); return true; })()`);
  await sleep(240);

  /* =====================================================================
     五、钓点选择弹框
     ===================================================================== */
  await js(`(() => { window.scrollTo({ top: Math.min(120, document.documentElement.scrollHeight - innerHeight), left: 0, behavior: 'instant' }); return true; })()`);
  await sleep(80);
  const pageBefore = await js(`(() => { const h = ${HOOK}; const snap = h.snapshot(); return { y: window.scrollY, phase: snap.phase, plays: snap.audio.plays.length, hint: snap.hint }; })()`);
  await js(`(() => { ${HOOK}.setLevel(1); ${HOOK}.setSpot('harbor'); document.querySelector('[data-spot-cycle]').click(); return true; })()`);
  await sleep(300);
  const modal = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const h = ${HOOK};
    const o = q('[data-spotsheet]');
    const r = o.getBoundingClientRect();
    const mask = o.querySelector('.mod-cf-mask');
    const drawer = o.querySelector('.mod-cf-drawer');
    const mcs = getComputedStyle(mask);
    const dcs = getComputedStyle(drawer);
    const list = q('[data-spotlist]');
    const close = q('[data-close-spots]');
    const cr = close.getBoundingClientRect();
    const reef = o.querySelector('[data-spot="reef"]');
    const rr = reef.getBoundingClientRect();
    const reefPt = { x: rr.left + rr.width / 2, y: rr.top + rr.height / 2 };
    const closePt = { x: cr.left + cr.width / 2, y: cr.top + cr.height / 2 };
    const reefHit = document.elementFromPoint(reefPt.x, reefPt.y);
    const closeHit = document.elementFromPoint(closePt.x, closePt.y);
    const items = [...o.querySelectorAll('[data-spot]')].map((b) => {
      const cs = getComputedStyle(b);
      const br = b.getBoundingClientRect();
      return { id: b.dataset.spot, text: b.textContent.replace(/\\s+/g, ' ').trim(), active: b.classList.contains('is-active'), locked: b.classList.contains('is-locked'), disabled: b.getAttribute('aria-disabled'), borderStyle: cs.borderTopStyle, radius: cs.borderTopLeftRadius, h: br.height };
    });
    return {
      open: o.classList.contains('is-open'), parentBody: o.parentElement === document.body,
      fixed: getComputedStyle(o).position, z: parseInt(getComputedStyle(o).zIndex, 10),
      cover: Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight,
      maskBg: mcs.backgroundColor, maskOp: mcs.opacity, maskZ: parseInt(mcs.zIndex, 10),
      drawerZ: parseInt(dcs.zIndex, 10), drawerBg: dcs.backgroundImage, drawerHasRgba: /rgba\\(/.test(dcs.backgroundImage),
      drawerOp: dcs.opacity, drawerRadius: dcs.borderTopLeftRadius,
      title: q('[data-spotsheet] .mod-cf-drawer-title').textContent,
      close: { w: cr.width, h: cr.height, radius: getComputedStyle(close).borderTopLeftRadius, svg: Boolean(close.querySelector('svg')) },
      items,
      listOverflow: getComputedStyle(list).overflowY, listOverscroll: getComputedStyle(list).overscrollBehavior,
      listTouch: getComputedStyle(list).touchAction,
      inert: Boolean(q('.mod-cf')?.closest('[inert]')), htmlLocked: document.documentElement.classList.contains('mod-cf-modal-open'),
      paused: h.snapshot().paused, overlays: h.snapshot().overlays, backgroundInert: Boolean(q('footer')?.closest('[inert]')),
      msgHidden: q('[data-spotmsg]').hidden,
      sheetInert: Boolean(o.inert), sheetPE: getComputedStyle(o).pointerEvents,
      reefHit: Boolean(reefHit && reefHit.closest('[data-spot="reef"]')),
      closeHit: Boolean(closeHit && closeHit.closest('[data-close-spots]')),
      reefPt, closePt
    };
  })()`);
  check('钓点按钮打开底部选择弹框：全屏固定遮罩 + body 顶层 + z≥8000，遮罩不透明且低于抽屉、点穿透层 inert + 锁滚动 + 暂停',
    modal.open === true && modal.parentBody === true && modal.fixed === 'fixed' && modal.z >= 8000 && modal.cover === true
      && /^rgb\(2, 7, 15\)$/.test(modal.maskBg) && parseFloat(modal.maskOp) >= 0.99 && modal.maskZ < modal.drawerZ
      && modal.drawerBg.includes('linear-gradient') && modal.drawerHasRgba === false && modal.drawerOp === '1' && modal.drawerRadius === '4px'
      && modal.title === '选择钓点' && modal.close.w >= 44 && modal.close.h >= 44 && modal.close.radius === '2px' && modal.close.svg === true
      && modal.inert === true && modal.backgroundInert === true && modal.htmlLocked === true && modal.paused === true && modal.overlays.spots === true,
    JSON.stringify({ cover: modal.cover, z: modal.z, mask: modal.maskBg, drawer: modal.drawerBg, close: modal.close }));
  check('钓点弹框真实命中：浮层自身不被锁成 inert / pointer-events:none，钓点项与关闭按钮 elementFromPoint 落在弹框内',
    modal.sheetInert === false && modal.sheetPE === 'auto' && modal.reefHit === true && modal.closeHit === true,
    JSON.stringify({ inert: modal.sheetInert, pe: modal.sheetPE, reefHit: modal.reefHit, closeHit: modal.closeHit }));
  check('钓点列表：霓虹港湾（浅水）/ 数据暗礁（中水）/ 深渊核心（深水）三张终端卡片，显示当前使用、锁定等级与深度条',
    modal.items.length === 3 && modal.items.map((i) => i.id).join(',') === 'harbor,reef,abyss'
      && modal.items[0].active === true && modal.items[0].locked === false && modal.items[0].text.includes('霓虹港湾') && modal.items[0].text.includes('浅水') && modal.items[0].text.includes('使用中')
      && modal.items[1].locked === true && modal.items[1].borderStyle === 'dashed' && modal.items[1].disabled === 'true' && modal.items[1].text.includes('数据暗礁') && modal.items[1].text.includes('中水') && modal.items[1].text.includes('LV.3 解锁')
      && modal.items[2].locked === true && modal.items[2].text.includes('深渊核心') && modal.items[2].text.includes('深水') && modal.items[2].text.includes('LV.6 解锁')
      && modal.items.every((i) => i.radius === '2px' && i.h >= 60)
      && modal.listOverflow === 'auto' && modal.listOverscroll === 'contain' && modal.listTouch === 'pan-y',
    JSON.stringify(modal.items.map((i) => [i.id, i.text, i.borderStyle, i.h])));
  await t.tapPoint(modal.reefPt.x, modal.reefPt.y);
  await sleep(260);
  const lockedPick = await js(`(() => {
    const h = ${HOOK};
    const msg = document.querySelector('[data-spotmsg]');
    return { open: document.querySelector('[data-spotsheet]').classList.contains('is-open'), spot: h.snapshot().spot, hint: h.snapshot().hint, msgHidden: msg.hidden, msg: msg.textContent, paused: h.snapshot().paused };
  })()`);
  check('Lv.1 点锁定项：弹框保持打开并显示解锁提示条 + 阶段提示，不切换钓点',
    lockedPick.open === true && lockedPick.spot === 'harbor' && lockedPick.hint.includes('需要 Lv.3')
      && lockedPick.msgHidden === false && lockedPick.msg.includes('需要 Lv.3') && lockedPick.msg.includes('当前 Lv.1') && lockedPick.paused === true,
    JSON.stringify(lockedPick));
  const wheelIsolation = await js(`(async () => {
    const list = document.querySelector('[data-spotlist]');
    const beforeY = window.scrollY;
    list.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 160));
    return { beforeY, afterY: window.scrollY, listTop: list.scrollTop, bodyOverflow: getComputedStyle(document.documentElement).overflow };
  })()`);
  check('钓点弹框滚动隔离：内部列表 overscroll-behavior: contain，滚轮/滚动不带动底层页面',
    wheelIsolation.afterY === wheelIsolation.beforeY && wheelIsolation.bodyOverflow === 'hidden',
    JSON.stringify(wheelIsolation));
  await sleep(220);
  const blankInfo = await js(`(() => {
    const h = ${HOOK};
    const before = h.snapshot();
    const o = document.querySelector('[data-spotsheet]');
    const dr = o.querySelector('.mod-cf-drawer').getBoundingClientRect();
    return { before, x: Math.round(innerWidth / 2), y: Math.max(14, Math.round(dr.top / 2)) };
  })()`);
  await t.tapPoint(blankInfo.x, blankInfo.y);
  await sleep(340);
  const maskClose = await js(`(() => {
    const h = ${HOOK};
    const after = h.snapshot();
    const o = document.querySelector('[data-spotsheet]');
    const cast = document.querySelector('[data-action="cast"]');
    const cr = cast.getBoundingClientRect();
    const under = document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2);
    return {
      open: after.overlays.spots, phase: after.phase, paused: after.paused, locked: after.scrollLocked,
      hint: after.hint, playsAfter: after.audio.plays.length,
      pointerEvents: getComputedStyle(o).pointerEvents, visibility: getComputedStyle(o).visibility,
      htmlLocked: document.documentElement.classList.contains('mod-cf-modal-open'), pageY: window.scrollY,
      underOverlay: Boolean(under && under.closest('.mod-cf-overlay')), underCast: Boolean(under && under.closest('[data-action="cast"]'))
    };
  })()`);
  maskClose.wasOpen = blankInfo.before.overlays.spots;
  maskClose.hintBefore = blankInfo.before.hint;
  maskClose.playsBefore = blankInfo.before.audio.plays.length;
  check('点遮罩空白只关闭弹框：不穿透到底层、不触发抛竿/收线，解除暂停 / inert / 滚动锁，保持页面滚动位置',
    maskClose.wasOpen === true && maskClose.open === false && maskClose.phase === 'ready'
      && maskClose.paused === false && maskClose.locked === false && maskClose.hint === maskClose.hintBefore
      && maskClose.playsAfter === maskClose.playsBefore && maskClose.pointerEvents === 'none' && maskClose.visibility === 'hidden'
      && maskClose.htmlLocked === false && maskClose.pageY === pageBefore.y
      && maskClose.underOverlay === false && maskClose.underCast === true,
    JSON.stringify({ ...maskClose, pageYBefore: pageBefore.y }));

  /* -------- 关闭按钮 / Esc / 反复开关 / 等级选择 -------- */
  await js(`(() => { const h = ${HOOK}; h.openSpotSheet(true); return true; })()`);
  await sleep(140);
  const closePt = await js(`(() => { const b = document.querySelector('[data-close-spots]'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await t.tapPoint(closePt.x, closePt.y);
  await sleep(280);
  const closeBtnClosed = await js(`(() => { const h = ${HOOK}.snapshot(); return { open: h.overlays.spots, paused: h.paused, locked: h.scrollLocked }; })()`);
  check('钓点弹框关闭按钮（44px HUD 切角，真实点按）关闭后恢复暂停与滚动状态', closeBtnClosed.open === false && closeBtnClosed.paused === false && closeBtnClosed.locked === false, JSON.stringify(closeBtnClosed));

  await js(`(() => { const h = ${HOOK}; h.openSpotSheet(true); return true; })()`);
  await sleep(120);
  await js(`(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); return true; })()`);
  await sleep(260);
  const escClosed = await js(`(() => { const h = ${HOOK}.snapshot(); return { open: h.overlays.spots, paused: h.paused, locked: h.scrollLocked }; })()`);
  check('Esc 可关闭钓点弹框并恢复底层', escClosed.open === false && escClosed.paused === false && escClosed.locked === false, JSON.stringify(escClosed));

  const cycleOk = await js(`(async () => {
    const h = ${HOOK};
    const results = [];
    for (let i = 0; i < 4; i += 1) {
      h.openSpotSheet(true);
      await new Promise((r) => setTimeout(r, 90));
      const openState = { open: h.snapshot().overlays.spots, locked: h.snapshot().scrollLocked, paused: h.snapshot().paused, nodes: document.querySelectorAll('[data-spotsheet]').length };
      h.openSpotSheet(false);
      await new Promise((r) => setTimeout(r, 90));
      results.push({ ...openState, closed: h.snapshot().overlays.spots, afterLock: h.snapshot().scrollLocked, afterPaused: h.snapshot().paused });
    }
    return results;
  })()`);
  check('钓点弹框反复开关 4 次：不产生重复浮层节点，无滚动锁 / 暂停残留',
    cycleOk.every((r) => r.open === true && r.locked === true && r.paused === true && r.nodes === 1 && r.closed === false && r.afterLock === false && r.afterPaused === false),
    JSON.stringify(cycleOk[0]));

  // 三类弹层（鱼竿 / 钓点 / 图鉴）视觉与遮罩统一
  const overlayStyles = await js(`(async () => {
    const h = ${HOOK};
    const out = [];
    const read = (name) => {
      const o = document.querySelector('.mod-cf-overlay.is-open');
      const mask = o.querySelector('.mod-cf-mask');
      const drawer = o.querySelector('.mod-cf-drawer');
      const close = o.querySelector('.mod-cf-close');
      const mcs = getComputedStyle(mask);
      const dcs = getComputedStyle(drawer);
      const cr = close.getBoundingClientRect();
      return { name, parentBody: o.parentElement === document.body, fixed: getComputedStyle(o).position, z: parseInt(getComputedStyle(o).zIndex, 10), maskBg: mcs.backgroundColor, maskOp: mcs.opacity, maskZ: parseInt(mcs.zIndex, 10), drawerZ: parseInt(dcs.zIndex, 10), drawerBg: dcs.backgroundImage, hasRgba: /rgba\\(/.test(dcs.backgroundImage), drawerOp: dcs.opacity, closeW: cr.width, closeH: cr.height, closeRadius: getComputedStyle(close).borderTopLeftRadius, svg: Boolean(close.querySelector('svg')) };
    };
    h.openRodSheet(false); h.openSpotSheet(false); h.openCodex(false);
    await new Promise((r) => setTimeout(r, 60));
    h.openRodSheet(true);
    await new Promise((r) => setTimeout(r, 80));
    out.push(read('rods'));
    h.openSpotSheet(true);
    await new Promise((r) => setTimeout(r, 80));
    out.push(read('spots'));
    h.openCodex(true, 'fish');
    await new Promise((r) => setTimeout(r, 80));
    out.push(read('codex'));
    h.openCodex(false);
    await new Promise((r) => setTimeout(r, 200));
    return { out, overlayCount: document.querySelectorAll('.mod-cf-overlay').length, locked: document.documentElement.classList.contains('mod-cf-modal-open'), paused: h.snapshot().paused };
  })()`);
  check('图鉴 / 钓点 / 鱼竿三类弹层统一：全屏固定遮罩 z≥8000、不透明遮罩与 hex 面板、44px 切角 SVG 关闭按钮、一次只开一个',
    overlayStyles.out.length === 3 && overlayStyles.out.every((o) => o.parentBody && o.fixed === 'fixed' && o.z >= 8000
      && /^rgb\(2, 7, 15\)$/.test(o.maskBg) && parseFloat(o.maskOp) >= 0.99 && o.maskZ < o.drawerZ
      && o.drawerBg.includes('linear-gradient') && o.hasRgba === false && o.drawerOp === '1'
      && o.closeW >= 44 && o.closeH >= 44 && o.closeRadius === '2px' && o.svg === true)
      && overlayStyles.overlayCount === 3 && overlayStyles.locked === false && overlayStyles.paused === false,
    JSON.stringify(overlayStyles.out));

  // Lv.3 选择数据暗礁：立即应用并自动关闭，HUD / 存档 / 提示同步
  await js(`(() => { const h = ${HOOK}; h.setLevel(3); document.querySelector('[data-spot-cycle]').click(); return true; })()`);
  await sleep(300);
  const reefOpen = await js(`(() => ({
    open: ${HOOK}.snapshot().overlays.spots,
    items: [...document.querySelectorAll('[data-spot]')].map((b) => ({ id: b.dataset.spot, locked: b.classList.contains('is-locked'), active: b.classList.contains('is-active'), disabled: b.getAttribute('aria-disabled') }))
  }))()`);
  check('Lv.3 打开钓点弹框：数据暗礁变为可选、深渊核心仍锁定、当前港湾选中',
    reefOpen.open === true && reefOpen.items[0].active === true
      && reefOpen.items[1].locked === false && reefOpen.items[1].disabled === 'false'
      && reefOpen.items[2].locked === true && reefOpen.items[2].disabled === 'true',
    JSON.stringify(reefOpen.items));
  const reefPick = await js(`(async () => {
    const h = ${HOOK};
    document.querySelector('[data-spot="reef"]').click();
    await new Promise((r) => setTimeout(r, 280));
    const s = h.snapshot();
    const o = document.querySelector('[data-spotsheet]');
    return {
      open: s.overlays.spots, spot: s.spot, phase: s.phase, paused: s.paused, locked: s.scrollLocked, hint: s.hint,
      name: document.querySelector('[data-spotname]').textContent, depth: document.querySelector('[data-spotdepth]').textContent,
      aria: document.querySelector('[data-spot-cycle]').getAttribute('aria-label'),
      plays: s.audio.plays.includes('ui'), stored: JSON.parse(localStorage.getItem(${JSON.stringify(STORE_KEY)})).spot,
      pointerEvents: getComputedStyle(o).pointerEvents, visibility: getComputedStyle(o).visibility,
      focusBack: document.activeElement === document.querySelector('[data-spot-cycle]') || document.activeElement === document.body
    };
  })()`);
  check('Lv.3 选中数据暗礁：立即应用并自动关闭，HUD 名称/水深、提示、存档 spot 同步，焦点与交互恢复',
    reefPick.open === false && reefPick.spot === 'reef' && reefPick.phase === 'ready' && reefPick.paused === false && reefPick.locked === false
      && reefPick.hint.includes('数据暗礁') && reefPick.name === '数据暗礁' && reefPick.depth === '中水'
      && reefPick.aria.includes('数据暗礁') && reefPick.plays === true && reefPick.stored === 'reef'
      && reefPick.pointerEvents === 'none' && reefPick.visibility === 'hidden' && reefPick.focusBack === true,
    JSON.stringify(reefPick));

  // 选择当前已在使用钓点：只关闭并提示
  await js(`(() => { ${HOOK}.openSpotSheet(true); return true; })()`);
  await sleep(140);
  await js(`(() => { document.querySelector('[data-spot="reef"]').click(); return true; })()`);
  await sleep(240);
  const samePick = await js(`(() => { const s = ${HOOK}.snapshot(); return { spot: s.spot, open: s.overlays.spots, hint: s.hint, phase: s.phase }; })()`);
  check('再次选中当前钓点：关闭弹框并提示当前所在，状态保持 ready', samePick.spot === 'reef' && samePick.open === false && samePick.hint.includes('数据暗礁') && samePick.phase === 'ready', JSON.stringify(samePick));

  // Lv.6 深渊核心 -> 再切回霓虹港湾
  await js(`(() => { const h = ${HOOK}; h.setLevel(6); h.openSpotSheet(true); return true; })()`);
  await sleep(140);
  await js(`(() => { document.querySelector('[data-spot="abyss"]').click(); return true; })()`);
  await sleep(240);
  const abyssPick = await js(`(() => { const s = ${HOOK}.snapshot(); return { spot: s.spot, depth: document.querySelector('[data-spotdepth]').textContent, open: s.overlays.spots, hint: s.hint }; })()`);
  await js(`(() => { ${HOOK}.openSpotSheet(true); return true; })()`);
  await sleep(140);
  await js(`(() => { document.querySelector('[data-spot="harbor"]').click(); return true; })()`);
  await sleep(240);
  const harborPick = await js(`(() => { const s = ${HOOK}.snapshot(); return { spot: s.spot, depth: document.querySelector('[data-spotdepth]').textContent, open: s.overlays.spots, hint: s.hint, locked: s.scrollLocked, paused: s.paused }; })()`);
  check('Lv.6 可选深渊核心，再切回霓虹港湾：区域与水深同步且状态锁全部恢复',
    abyssPick.spot === 'abyss' && abyssPick.depth === '深水' && abyssPick.open === false && abyssPick.hint.includes('深渊核心')
      && harborPick.spot === 'harbor' && harborPick.depth === '浅水' && harborPick.open === false && harborPick.hint.includes('霓虹港湾')
      && harborPick.locked === false && harborPick.paused === false,
    JSON.stringify({ abyss: abyssPick, harbor: harborPick }));

  /* =====================================================================
     六、多视口布局：320 / 375 / 390 / 844×390
     ===================================================================== */
  for (const [vw, vh] of [[390, 844], [375, 667], [320, 568], [844, 390]]) {
    await t.setViewport(vw, vh, { mobile: true, touch: true, dpr: 2 });
    await t.goto('game/cyber-fishing', 460);
    await waitFor(`Boolean(${HOOK})`, 8000);
    await sleep(160);
    const m = await js(`(() => {
      const q = (s) => document.querySelector(s);
      const rect = (s) => q(s).getBoundingClientRect();
      const top = q('.mod-cf-top');
      const stage = rect('.mod-cf-stage');
      const bar = rect('.mod-cf-bottom');
      const metaKids = [...top.querySelectorAll('.mod-cf-hudrow.is-meta > *')].map((e) => Math.round(e.getBoundingClientRect().top));
      const ctlKids = [...top.querySelectorAll('.mod-cf-hudrow.is-ctl > *')].map((e) => Math.round(e.getBoundingClientRect().top));
      const icons = [...top.querySelectorAll('.mod-cf-icon')].map((b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height }; });
      const btns = [...document.querySelectorAll('.mod-cf-bottom button')].map((b) => {
        const r = b.getBoundingClientRect();
        const em = b.querySelector('em');
        const cs = getComputedStyle(em);
        return { w: r.width, h: r.height, sw: b.scrollWidth, cw: b.clientWidth, emDisplay: cs.display, emWhite: cs.whiteSpace, emSW: em.scrollWidth, emCW: em.clientWidth, emH: em.getBoundingClientRect().height, emText: em.textContent };
      });
      return {
        vw: innerWidth, vh: innerHeight,
        docSW: document.documentElement.scrollWidth, bodySW: document.body.scrollWidth,
        topH: rect('.mod-cf-top').height, metaH: rect('.mod-cf-hudrow.is-meta').height, ctlH: rect('.mod-cf-hudrow.is-ctl').height,
        metaTops: metaKids, ctlTops: ctlKids, icons,
        stageW: stage.width, stageH: stage.height, barH: bar.height,
        btns,
        spotRect: (() => { const r = rect('[data-spot-cycle]'); return { h: r.height, w: r.width, right: r.right }; })(),
        topRight: top.getBoundingClientRect().right, topLeft: top.getBoundingClientRect().left,
        overflowEls: [...document.querySelectorAll('.mod-cf-top, .mod-cf-bottom')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        canvasRatio: (() => { const c = q('.mod-cf-canvas'); const r = c.getBoundingClientRect(); return r.width / r.height; })()
      };
    })()`);
    const short = vw === 320 ? '320px 窄屏' : vw === 844 ? '844×390 横屏' : `${vw}×${vh} 竖屏`;
    check(`${short}：无横向滚动，HUD 两行 66px 不换行，舞台为视觉中心（高度 > 顶部×2.5 且 > 底栏×2），底部三键 ≥44 同高、文案不换行不截断`,
      m.docSW <= m.vw + 1 && m.bodySW <= m.vw + 1 && m.overflowEls === 0
      && m.topH >= 64 && m.topH <= 68 && m.metaH === 20 && m.ctlH === 44
      && new Set(m.metaTops).size === 1 && new Set(m.ctlTops).size === 1
      && m.icons.every((i) => i.w >= 44 && i.h >= 44) && m.spotRect.h >= 44
      && m.topLeft >= 0 && m.topRight <= m.vw
      && Math.abs(m.canvasRatio - 384 / 216) < 0.02
      && m.stageH > m.topH * 2.5 && m.stageH > m.barH * 2
      && m.stageW >= Math.min(m.vw, m.vh) - (vw === 844 ? 20 : 60)
      && m.btns.length === 3 && m.btns.every((b) => b.w >= 44 && b.h >= 44)
      && Math.max(...m.btns.map((b) => b.h)) - Math.min(...m.btns.map((b) => b.h)) < 1
      && m.btns.every((b) => b.sw <= b.cw + 1 && b.emDisplay !== 'none' && b.emWhite === 'nowrap' && b.emSW <= b.emCW + 1 && b.emH <= 13),
      JSON.stringify({ vw: m.vw, docSW: m.docSW, topH: m.topH, stage: [Math.round(m.stageW), Math.round(m.stageH)], barH: Math.round(m.barH), btns: m.btns.map((b) => [Math.round(b.w), Math.round(b.h), b.emSW - b.emCW]) }));
  }

  /* =====================================================================
     六·五、关闭钓点弹框不闪屏 + 三处钓点各有独立舞台背景
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/cyber-fishing', 460);
  await waitFor(`Boolean(${HOOK})`, 8000);
  await sleep(160);
  const closeState = await js(`(async () => {
    const btn = document.querySelector('[data-spot-cycle]');
    btn.click();
    await new Promise((r) => setTimeout(r, 220));
    const overlay = document.querySelector('[data-spotsheet]');
    const close = overlay.querySelector('[data-close-spots]');
    const cs0 = getComputedStyle(overlay);
    const before = { open: overlay.classList.contains('is-open'), op: cs0.opacity, vis: cs0.visibility, trans: cs0.transitionDuration };
    close.click();
    const cs1 = getComputedStyle(overlay);
    const sync = { open: overlay.classList.contains('is-open'), op: cs1.opacity, vis: cs1.visibility };
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const cs2 = getComputedStyle(overlay);
    const after = { op: cs2.opacity, vis: cs2.visibility };
    const br = btn.getBoundingClientRect();
    const hit = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
    return {
      before, sync, after,
      locked: document.documentElement.classList.contains('mod-cf-modal-open'),
      rootInert: Boolean(document.querySelector('.mod-cf')?.closest('[inert]')),
      spotHit: Boolean(hit && btn.contains(hit))
    };
  })()`);
  check('关闭钓点弹框整层瞬切：transition 0s，关闭当帧 opacity 0 / visibility hidden，无半透明淡出透底闪屏，主界面按钮立即恢复可命中',
    closeState.before.open === true && closeState.before.op === '1' && closeState.before.vis === 'visible' && closeState.before.trans === '0s'
      && closeState.sync.open === false && closeState.sync.op === '0' && closeState.sync.vis === 'hidden'
      && closeState.after.op === '0' && closeState.after.vis === 'hidden'
      && closeState.locked === false && closeState.rootInert === false && closeState.spotHit === true,
    JSON.stringify(closeState));

  const stageScenes = await js(`(async () => {
    const snap = () => {
      const c = document.querySelector('.mod-cf-canvas');
      const ctx = c.getContext('2d');
      const d = c.toDataURL('image/png');
      let h = 2166136261;
      for (let i = 0; i < d.length; i += 1) { h ^= d.charCodeAt(i); h = Math.imul(h, 16777619); }
      const px = (x, y) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3).join(',');
      return { hash: (h >>> 0).toString(16), sky: px(220, 10), water: px(208, 126), spot: ${HOOK}.snapshot().spot };
    };
    ${HOOK}.setLevel(6);
    const out = {};
    for (const id of ['reef', 'abyss', 'harbor']) {
      document.querySelector('[data-spot-cycle]').click();
      await new Promise((r) => setTimeout(r, 180));
      document.querySelector('[data-spot="' + id + '"]').click();
      await new Promise((r) => setTimeout(r, 180));
      out[id] = snap();
    }
    out.name = document.querySelector('[data-spotname]').textContent;
    out.transition = getComputedStyle(document.querySelector('[data-spotsheet]')).transitionDuration;
    return out;
  })()`);
  check('三处钓点切换后主舞台背景整张更换：霓虹港湾 / 数据暗礁 / 深渊核心各自不同像素底图与天空 / 水色，切回港湾同步恢复',
    stageScenes.harbor.hash !== stageScenes.reef.hash && stageScenes.reef.hash !== stageScenes.abyss.hash && stageScenes.harbor.hash !== stageScenes.abyss.hash
      && new Set([stageScenes.harbor.sky, stageScenes.reef.sky, stageScenes.abyss.sky]).size === 3
      && new Set([stageScenes.harbor.water, stageScenes.reef.water, stageScenes.abyss.water]).size === 3
      && stageScenes.reef.spot === 'reef' && stageScenes.abyss.spot === 'abyss' && stageScenes.harbor.spot === 'harbor' && stageScenes.name === '霓虹港湾',
    JSON.stringify(stageScenes));

  /* =====================================================================
     七、退出路由清理（含弹框打开中 + 待触发的提示定时器）
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/cyber-fishing', 460);
  await waitFor(`Boolean(${HOOK})`, 8000);
  await sleep(140);
  await js(`(() => { ${HOOK}.setLevel(1); document.querySelector('[data-spot-cycle]').click(); return true; })()`);
  await sleep(220);
  const beforeLeave = await js(`({ open: ${HOOK}.snapshot().overlays.spots, locked: document.documentElement.classList.contains('mod-cf-modal-open') })`);
  await t.goto('games', 520);
  await waitFor(`!document.querySelector('.mod-cf')`, 6000);
  await sleep(2750);
  const afterLeave = await js(`(() => ({
    open: ${beforeLeave.open},
    hook: Boolean(document.querySelector('.mod-cf')?.__cyberFishing),
    overlays: document.querySelectorAll('.mod-cf-overlay, [data-spotsheet], [data-sheet], [data-rodsheet]').length,
    htmlLocked: document.documentElement.classList.contains('mod-cf-modal-open'),
    htmlOverflow: getComputedStyle(document.documentElement).overflow,
    overlayInert: Boolean(document.querySelector('footer')?.closest('[inert]')),
    storedSpot: JSON.parse(localStorage.getItem(${JSON.stringify(STORE_KEY)})).spot
  }))()`);
  check('弹框打开中退出路由：body 顶层浮层全部移除、滚动锁 / inert 解除、提示定时器无残留（等待 2.75s 无报错）',
    beforeLeave.open === true && beforeLeave.locked === true && afterLeave.hook === false && afterLeave.overlays === 0
      && afterLeave.htmlLocked === false && afterLeave.htmlOverflow !== 'hidden' && afterLeave.overlayInert === false
      && afterLeave.storedSpot === 'harbor',
    JSON.stringify(afterLeave));

  await t.goto('game/cyber-fishing', 460);
  await waitFor(`Boolean(${HOOK})`, 8000);
  await sleep(140);
  await js(`(() => { document.querySelector('[data-spot-cycle]').click(); return true; })()`);
  await sleep(220);
  const reenter = await js(`(() => ({ open: ${HOOK}.snapshot().overlays.spots, paused: ${HOOK}.snapshot().paused, locked: ${HOOK}.snapshot().scrollLocked }))()`);
  await js(`(() => { ${HOOK}.openSpotSheet(false); return true; })()`);
  await sleep(180);
  check('重新进入模块后仍可正常打开钓点弹框并恢复，无重复节点',
    reenter.open === true && reenter.paused === true && reenter.locked === true && await js(`document.querySelectorAll('[data-spotsheet]').length`) === 1,
    JSON.stringify(reenter));

  check('霓虹钓手 HUD / 弹框 / 弹层回归全程无控制台报错', t.runtimeErrors.length === 0, t.runtimeErrors.join(' | '));
} catch (error) {
  console.error(error);
  t.check('HUD / 弹框 / 弹层回归流程完整执行', false, error?.stack || String(error));
} finally {
  code = t.finish() ? 1 : 0;
  await t.close();
}
process.exit(code);
