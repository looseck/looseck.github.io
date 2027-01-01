/**
 * 鲸吞万物 WHALE_EATER.EXE 回归：
 * - 注册 / 路由 / 像素硬键（0 圆角、44px 启动键、34px 小像素键 44px 热区）、待机屏、分段进化条；
 * - 390 / 320 竖屏与 844×390 横屏一屏适配、无横向溢出；1280 桌面宽度基线；
 * - 单指拖动跟手、拖出边界夹取；粒子上限（手机 80 / 桌面 120）；
 * - 左右掉头（6px 阈值 + 85ms 迟滞 + 120ms 压扁回弹）与上下俯仰（±8°，纯垂直不误翻）；
 * - 四阶段进化：幼鲸短进化、利维坦 / 赛博鲲 OVERLOAD 叠层与盖章、第四阶段四边遮罩（32 块）；
 * - 吞尽边缘结算弹窗、再吞一局、返回待机、最高质量本地持久化；
 * - 暂停 → 重开二次确认弹窗；音效 / 震动开关持久化；减弱动效降级。
 * 运行：node tests/whale-eater.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'whale-eater' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;

  const rectExpr = (selector) => `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
  })()`;

  async function openRoute(route, rootSelector) {
    await t.goto(route, 180);
    await waitFor(`Boolean(document.querySelector(${JSON.stringify(rootSelector)}))`, 8000, 50);
    await waitFor(`Boolean(window.__whaleEaterDebug)`, 4000, 50);
    await sleep(280);
  }

  async function rootFit() {
    return js(`(() => {
      const root = document.querySelector('.mod-whale-eater');
      const stage = document.querySelector('.mod-we-stage');
      const canvas = document.querySelector('.mod-we-canvas');
      const hud = document.querySelector('.mod-we-hud');
      const b = root.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const c = canvas.getBoundingClientRect();
      return {
        top: Math.round(b.top), bottom: Math.round(b.bottom), width: Math.round(b.width),
        stageW: Math.round(s.width), stageH: Math.round(s.height),
        canvasW: Math.round(c.width), canvasH: Math.round(c.height),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        hudOverflow: hud.scrollWidth - hud.clientWidth,
        vh: window.innerHeight, vw: window.innerWidth
      };
    })()`);
  }

  /* ======================================================================
     1. 1280 桌面：模块基线、像素硬键、待机屏、粒子 120 封顶、暂停/重开确认
     ====================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await openRoute('game/whale-eater', '.mod-whale-eater');

  const deskIdle = await js(`(() => {
    const root = document.querySelector('.mod-whale-eater');
    const start = document.querySelector('#mod-we-start');
    const startRect = start.getBoundingClientRect();
    const iconBtns = [...document.querySelectorAll('.mod-we-iconbtn')].map((el) => {
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { w: Math.round(b.width), h: Math.round(b.height), radius: cs.borderRadius };
    });
    const segs = [...document.querySelectorAll('.mod-we-seg')].map((el) => el.dataset.status);
    const standby = document.querySelector('#mod-we-standby');
    const canvas = document.querySelector('.mod-we-canvas');
    return {
      title: document.querySelector('.mod-we-title')?.textContent.trim(),
      sub: document.querySelector('.mod-we-sub')?.textContent.trim(),
      startText: start.textContent.trim(),
      startH: Math.round(startRect.height), startRadius: getComputedStyle(start).borderRadius,
      startBg: getComputedStyle(start).backgroundImage,
      iconBtns, segs,
      segCount: segs.length,
      standbyVisible: getComputedStyle(standby).display !== 'none',
      standbyKicker: document.querySelector('.mod-we-standby-kicker')?.textContent.trim(),
      hint: document.querySelector('.mod-we-hint')?.textContent.trim(),
      touchAction: getComputedStyle(canvas).touchAction,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  const deskFit = await rootFit();
  check(
    '1280 桌面：终端标题 / 四段进化条 / 待机屏 / 启动吞噬像素硬键',
    deskIdle.title === 'WHALE_EATER.EXE'
      && deskIdle.sub.includes('DEEP_SWALLOW')
      && deskIdle.startText === '启动吞噬'
      && deskIdle.standbyVisible
      && deskIdle.standbyKicker === 'SYSTEM_READY // DEEP_SWALLOW'
      && deskIdle.segCount === 4
      && deskIdle.segs.every((s) => s === 'pending' || s === 'current')
      && deskIdle.hint.includes('单指拖动'),
    JSON.stringify(deskIdle)
  );
  check(
    '1280 桌面：按钮 0 圆角平色硬键（启动键 44px、小像素键 34px、纯色背景）',
    deskIdle.startRadius === '0px'
      && deskIdle.startH >= 44
      && deskIdle.startBg === 'none'
      && deskIdle.iconBtns.length === 3
      && deskIdle.iconBtns.every((b) => b.radius === '0px' && b.w === 34 && b.h === 34),
    JSON.stringify({ startRadius: deskIdle.startRadius, startH: deskIdle.startH, startBg: deskIdle.startBg, icons: deskIdle.iconBtns })
  );
  check(
    '1280 桌面：舞台宽度基线 542+、无横向溢出、画布禁用浏览器手势',
    deskFit.canvasW >= 520 && deskFit.canvasH >= 480 && deskIdle.overflowX === false && deskIdle.touchAction === 'none',
    JSON.stringify({ deskFit, touchAction: deskIdle.touchAction })
  );

  // 启动 → 粒子 120 封顶 → 暂停 / 重开二次确认 → 继续
  await js(`document.querySelector('#mod-we-start').click(); true`);
  await sleep(220);
  const afterStartDesktop = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    standbyDisplay: getComputedStyle(document.querySelector('#mod-we-standby')).display
  })`);
  const asd = JSON.parse(afterStartDesktop);
  check(
    '桌面：点击启动进入运行态并隐藏待机叠层',
    asd.snap.state === 'active' && asd.standbyDisplay === 'none',
    afterStartDesktop
  );
  const deskParticles = await js(`window.__whaleEaterDebug.burst(300)`);
  check('桌面：吸入粒子封顶 120', deskParticles > 0 && deskParticles <= 120, `particles=${deskParticles}`);

  const pauseOpen = await js(`(() => {
    document.querySelector('#mod-we-pause').click();
    return JSON.stringify({
      snap: window.__whaleEaterDebug.snapshot(),
      pause: document.querySelector('#mod-we-pause-dialog').open
    });
  })()`);
  const po = JSON.parse(pauseOpen);
  check('暂停弹窗：运行中可打开并冻结为 paused', po.pause === true && po.snap.state === 'paused', pauseOpen);

  const restartOpen = await js(`(() => {
    document.querySelector('#mod-we-pause-restart').click();
    return JSON.stringify({
      pause: document.querySelector('#mod-we-pause-dialog').open,
      restart: document.querySelector('#mod-we-restart-dialog').open
    });
  })()`);
  const ro = JSON.parse(restartOpen);
  check('重开二次确认弹窗：从暂停弹窗进入并替换', ro.restart === true && ro.pause === false, restartOpen);

  const cancelBack = await js(`(() => {
    document.querySelector('#mod-we-restart-cancel').click();
    return JSON.stringify({
      pause: document.querySelector('#mod-we-pause-dialog').open,
      restart: document.querySelector('#mod-we-restart-dialog').open
    });
  })()`);
  const cb = JSON.parse(cancelBack);
  check('重开确认取消后返回暂停弹窗', cb.pause === true && cb.restart === false, cancelBack);

  await js(`document.querySelector('#mod-we-resume').click(); true`);
  await sleep(200);
  const resumed = await js(`JSON.stringify({ snap: window.__whaleEaterDebug.snapshot(), open: [...document.querySelectorAll('.mod-whale-eater dialog')].some((d) => d.open) })`);
  check('继续吞噬：恢复 active 且弹窗关闭', JSON.parse(resumed).snap.state === 'active' && JSON.parse(resumed).open === false, resumed);

  /* ======================================================================
     2. 390 手机竖屏：一屏适配、单指拖动、热区、80 粒子、四阶段与结算
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openRoute('game/whale-eater', '.mod-whale-eater');
  const fit390 = await rootFit();
  check(
    '390×844：模块一屏内、画布满宽无横向溢出',
    fit390.top >= 0 && fit390.bottom <= fit390.vh + 1 && fit390.overflowX <= 0
      && fit390.canvasW >= 340 && fit390.hudOverflow <= 1,
    JSON.stringify(fit390)
  );

  const hit390 = await js(`(() => {
    const btn = document.querySelector('#mod-we-sound');
    const b = btn.getBoundingClientRect();
    const cx = b.left + b.width / 2;
    const cy = b.top + b.height / 2;
    const hits = [[cx, b.top - 2], [cx, b.bottom + 2]].map(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return Boolean(el && el.closest('#mod-we-sound'));
    });
    return JSON.stringify({ hits, w: Math.round(b.width), h: Math.round(b.height) });
  })()`);
  check('390：34px 小像素键带 44px 触控热区', JSON.parse(hit390).hits.every(Boolean), hit390);

  await js(`document.querySelector('#mod-we-start').click(); true`);
  await sleep(260);
  const dragA = await js(`(() => {
    const canvas = document.querySelector('.mod-we-canvas');
    const b = canvas.getBoundingClientRect();
    const ev = (type, x, y) => new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: x, clientY: y,
      pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0
    });
    const sx = b.left + Math.round(b.width * 0.6);
    const sy = b.top + Math.round(b.height * 0.55);
    canvas.dispatchEvent(ev('pointerdown', sx, sy));
    const afterDown = window.__whaleEaterDebug.snapshot();
    canvas.dispatchEvent(ev('pointermove', sx + 26, sy + 30));
    const afterMove = window.__whaleEaterDebug.snapshot();
    canvas.dispatchEvent(ev('pointermove', sx - 4000, sy - 4000));
    const afterFar = window.__whaleEaterDebug.snapshot();
    canvas.dispatchEvent(ev('pointerup', sx - 4000, sy - 4000));
    const staged = window.__whaleEaterDebug.snapshot();
    return JSON.stringify({ afterDown, afterMove, afterFar, staged, width: b.width, height: b.height });
  })()`);
  const da = JSON.parse(dragA);
  check(
    '单指拖动：pointerdown 即接管目标点，pointermove 更新目标并在边界内夹取',
    da.afterDown.state === 'active'
      && Math.abs(da.afterDown.tx - da.width * 0.6) < 3
      && da.afterDown.ty < da.height * 0.55
      && da.afterMove.tx > da.afterDown.tx + 15
      && da.afterMove.ty > da.afterDown.ty + 15
      && da.afterFar.tx >= da.afterFar.r && da.afterFar.ty >= da.afterFar.r
      && da.afterFar.tx <= da.width - da.afterFar.r && da.afterFar.ty <= da.height - da.afterFar.r,
    dragA
  );
  await sleep(650);
  const follow = await js(`JSON.stringify(window.__whaleEaterDebug.snapshot())`);
  const fo = JSON.parse(follow);
  const distBefore = Math.hypot(da.afterFar.x - da.afterFar.tx, da.afterFar.y - da.afterFar.ty);
  const distAfter = Math.hypot(fo.x - fo.tx, fo.y - fo.ty);
  check(
    '拖动跟手：缓动后主角向目标点收敛，松手后停在舞台边界内',
    distAfter < distBefore - 8
      && fo.x >= fo.r - 0.5 && fo.y >= fo.r - 0.5
      && fo.x <= da.width - fo.r + 0.5 && fo.y <= da.height - fo.r + 0.5,
    JSON.stringify({ distBefore, distAfter, fo })
  );

  /* ---------- 掉头 + 俯仰：重新开局以 facing=1 起步，用确定性 advance 推帧 ---------- */
  const orient = await js(`(() => {
    document.querySelector('#mod-we-pause').click();
    document.querySelector('#mod-we-pause-restart').click();
    document.querySelector('#mod-we-restart-confirm').click();
    window.__whaleEaterDebug.clearItems();
    const c = document.querySelector('.mod-we-canvas');
    const b = c.getBoundingClientRect();
    const ev = (type, x, y) => c.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: b.left + x, clientY: b.top + y,
      pointerId: 11, pointerType: 'touch', isPrimary: true, button: 0
    }));
    const adv = (sec) => window.__whaleEaterDebug.advance(sec);
    ev('pointerdown', b.width * 0.22, b.height * 0.26);
    const start = window.__whaleEaterDebug.snapshot();
    const p1 = adv(0.05);
    const p2 = adv(0.06);
    const p3 = adv(0.30);
    ev('pointermove', b.width * 0.82, b.height * 0.85);
    const q1 = adv(0.05);
    const q2 = adv(0.06);
    const q3 = adv(0.35);
    const vs = window.__whaleEaterDebug.snapshot();
    ev('pointermove', vs.x + 2, b.height * 0.92);
    const v1 = adv(0.28);
    const vs2 = window.__whaleEaterDebug.snapshot();
    ev('pointermove', vs2.x + 2, vs2.y + 1);
    const vs3 = window.__whaleEaterDebug.snapshot();
    window.__whaleEaterDebug.teleport(vs3.x, vs3.y);
    const lv = adv(0.9);
    ev('pointerup', b.width * 0.5, b.height * 0.5);
    const end = window.__whaleEaterDebug.snapshot();
    return JSON.stringify({
      start: { facing: start.facing, state: start.state }, p1, p2, p3, q1, q2, q3, v1, lv,
      endFacing: end.facing, endPitch: end.pitchDeg
    });
  })()`);
  const or = JSON.parse(orient);
  check(
    '掉头迟滞：目标在左侧 50ms 内保持朝右，超过 85ms 才翻成朝左并触发 120ms 压扁回弹',
    or.start.state === 'active' && or.start.facing === 1
      && or.p1.facing === 1 && or.p1.squash === 1
      && or.p2.facing === -1 && or.p2.squash < 0.96 && or.p2.squash >= 0.79
      && or.p3.facing === -1 && or.p3.squash === 1,
    JSON.stringify({ start: or.start, p1: or.p1, p2: or.p2, p3: or.p3 })
  );
  check(
    '上下俯仰：向上拖抬头（负角）、向右下拖先迟滞再翻朝右并低头（正角），幅度不超过 8°',
    or.p3.pitchDeg < -3 && or.p3.pitchDeg >= -8.01
      && or.q1.facing === -1
      && or.q2.facing === 1 && or.q2.squash < 0.96
      && or.q3.facing === 1 && or.q3.squash === 1 && or.q3.pitchDeg > 3 && or.q3.pitchDeg <= 8.01,
    JSON.stringify({ p3: or.p3, q1: or.q1, q2: or.q2, q3: or.q3 })
  );
  check(
    '纯垂直向下不误翻：水平差 < 阈值时保持朝向，松手停稳后俯仰回正',
    or.v1.facing === 1 && or.v1.pitchDeg > 3 && or.v1.pitchDeg <= 8.01
      && or.lv.squash === 1 && or.endFacing === 1 && Math.abs(or.lv.pitchDeg) < 0.8 && Math.abs(or.endPitch) < 0.8,
    JSON.stringify({ v1: or.v1, lv: or.lv, endFacing: or.endFacing, endPitch: or.endPitch })
  );

  const mParticles = await js(`window.__whaleEaterDebug.burst(300)`);
  check('390 手机：吸入粒子封顶 80', mParticles > 0 && mParticles <= 80, `particles=${mParticles}`);

  // 四阶段进化
  await js(`window.__whaleEaterDebug.grantMass(20); true`);
  await sleep(60);
  const stage1 = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    clsOverload: document.querySelector('.mod-whale-eater').classList.contains('is-overload'),
    overlayHidden: document.querySelector('#mod-we-overload').hidden,
    segs: [...document.querySelectorAll('.mod-we-seg')].map((el) => el.dataset.status),
    stageName: document.querySelector('#mod-we-stage').textContent.trim()
  })`);
  const s1 = JSON.parse(stage1);
  check(
    '阶段 2 霓虹幼鲸：短进化不触发 OVERLOAD，第 2 段进化条点亮',
    s1.snap.stage === 1 && s1.snap.evolutions.includes('whale') && s1.clsOverload === false
      && s1.overlayHidden === true && s1.stageName === '霓虹幼鲸'
      && s1.segs[0] === 'done' && s1.segs[1] === 'current',
    stage1
  );
  await sleep(560);

  await js(`window.__whaleEaterDebug.grantMass(40); true`);
  await sleep(80);
  const stage2 = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    clsOverload: document.querySelector('.mod-whale-eater').classList.contains('is-overload'),
    overlayHidden: document.querySelector('#mod-we-overload').hidden,
    stampKicker: document.querySelector('.mod-we-stamp-kicker').textContent.trim(),
    stampName: document.querySelector('#mod-we-stamp-name').textContent.trim(),
    rows: document.querySelectorAll('.mod-we-overload-row').length,
    segs: [...document.querySelectorAll('.mod-we-seg')].map((el) => el.dataset.status),
    stageName: document.querySelector('#mod-we-stage').textContent.trim()
  })`);
  const s2 = JSON.parse(stage2);
  check(
    '阶段 3 机械利维坦：触发 OVERLOAD（狂刷行 + 阶段印章）并点亮第 3 段',
    s2.snap.stage === 2 && s2.clsOverload === true && s2.overlayHidden === false
      && s2.stampKicker === 'EVOLVED //' && s2.stampName === 'MECH_LEVIATHAN'
      && s2.rows >= 4 && s2.segs[1] === 'done' && s2.segs[2] === 'current'
      && s2.stageName === '机械利维坦',
    stage2
  );
  await sleep(1650);
  const afterOverload = await js(`JSON.stringify({
    clsOverload: document.querySelector('.mod-whale-eater').classList.contains('is-overload'),
    overlayHidden: document.querySelector('#mod-we-overload').hidden,
    cinematic: window.__whaleEaterDebug.snapshot().cinematic
  })`);
  check('OVERLOAD 演出结束后关闭叠层并恢复操控', JSON.parse(afterOverload).clsOverload === false && JSON.parse(afterOverload).overlayHidden === true && JSON.parse(afterOverload).cinematic === '', afterOverload);

  await js(`window.__whaleEaterDebug.grantMass(60); window.__whaleEaterDebug.teleport(172, 320); true`);
  await sleep(80);
  const stage3 = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    edgeAttr: document.querySelector('.mod-whale-eater').dataset.edge,
    stampKicker: document.querySelector('.mod-we-stamp-kicker').textContent.trim(),
    stampName: document.querySelector('#mod-we-stamp-name').textContent.trim(),
    segs: [...document.querySelectorAll('.mod-we-seg')].map((el) => el.dataset.status),
    stageName: document.querySelector('#mod-we-stage').textContent.trim()
  })`);
  const s3 = JSON.parse(stage3);
  check(
    '阶段 4 赛博鲲：触发 ASCENDED OVERLOAD 并点亮第 4 段',
    s3.snap.stage === 3 && s3.snap.evolutions.includes('kun')
      && s3.stampKicker === 'ASCENDED //' && s3.stampName === 'CYBER_KUN'
      && s3.segs[2] === 'done' && s3.segs[3] === 'current' && s3.stageName === '赛博鲲',
    stage3
  );
  await sleep(1700);
  const edgeOn = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    edgeAttr: document.querySelector('.mod-whale-eater').dataset.edge,
    clsOverload: document.querySelector('.mod-whale-eater').classList.contains('is-overload'),
    overlayHidden: document.querySelector('#mod-we-overload').hidden
  })`);
  const eo = JSON.parse(edgeOn);
  check(
    '过载结束后进入吞屏幕边缘阶段：四边共 32 块遮罩生效',
    eo.snap.stage === 3 && eo.snap.edgePhase === true && eo.snap.edgesRemaining === 32
      && eo.edgeAttr === 'active' && eo.clsOverload === false && eo.overlayHidden === true,
    edgeOn
  );

  // 吞尽边缘 → 结算
  await js(`window.__whaleEaterDebug.consumeAllEdges(); true`);
  await sleep(150);
  const result = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    open: document.querySelector('#mod-we-result-dialog').open,
    title: document.querySelector('#mod-we-result-title').textContent.trim(),
    kicker: document.querySelector('#mod-we-result-dialog .mod-we-dialog-kicker').textContent.trim(),
    mass: document.querySelector('#mod-we-result-mass').textContent.trim(),
    stage: document.querySelector('#mod-we-result-stage').textContent.trim(),
    store: JSON.parse(localStorage.getItem('mod-whale-eater-v1') || 'null')
  })`);
  const re = JSON.parse(result);
  check(
    '吞尽屏幕边缘：结算弹窗显示最高质量 / 最终形态 / 用时，并写入本地最高纪录',
    re.open === true && re.title === '屏幕已被吞尽' && re.kicker === 'EDGE_CONSUMED // 100%'
      && re.snap.state === 'over' && Number(re.mass) >= 120 && re.stage === '赛博鲲'
      && re.store && re.store.bestMass >= 120 && re.store.bestStage === 3,
    result
  );

  await js(`document.querySelector('#mod-we-again').click(); true`);
  await sleep(260);
  const again = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    resultOpen: document.querySelector('#mod-we-result-dialog').open,
    standbyDisplay: getComputedStyle(document.querySelector('#mod-we-standby')).display
  })`);
  const ag = JSON.parse(again);
  check(
    '再吞一局：重新进入 active、质量清零、结算关闭且保留最高纪录',
    ag.snap.state === 'active' && ag.snap.stage === 0 && ag.snap.mass < 5 && ag.resultOpen === false
      && ag.standbyDisplay === 'none' && ag.snap.bestMass >= 120,
    again
  );

  await js(`window.__whaleEaterDebug.consumeAllEdges(); true`);
  await sleep(150);
  await js(`document.querySelector('#mod-we-to-standby').click(); true`);
  await sleep(240);
  const standbyBack = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    standbyDisplay: getComputedStyle(document.querySelector('#mod-we-standby')).display,
    bestText: document.querySelector('#mod-we-best').textContent.trim(),
    standbyStage: document.querySelector('#mod-we-standby-stage').textContent.trim()
  })`);
  const sb = JSON.parse(standbyBack);
  check(
    '返回待机：回到 idle 待机屏并展示历史最高形态',
    sb.snap.state === 'idle' && sb.standbyDisplay !== 'none' && sb.standbyStage === '赛博鲲' && Number(sb.bestText) >= 120,
    standbyBack
  );

  /* ======================================================================
     3. 音效 / 震动开关与持久化
     ====================================================================== */
  const beforeToggle = await js(`JSON.stringify([document.querySelector('#mod-we-sound').getAttribute('aria-pressed'), document.querySelector('#mod-we-vibrate').getAttribute('aria-pressed')])`);
  await js(`document.querySelector('#mod-we-sound').click(); document.querySelector('#mod-we-vibrate').click(); true`);
  await sleep(120);
  const toggled = await js(`JSON.stringify({
    sound: document.querySelector('#mod-we-sound').getAttribute('aria-pressed'),
    vibrate: document.querySelector('#mod-we-vibrate').getAttribute('aria-pressed'),
    store: JSON.parse(localStorage.getItem('mod-whale-eater-v1') || 'null')
  })`);
  const tg = JSON.parse(toggled);
  check(
    '音效 / 震动可关闭并写入本地存档',
    tg.sound === 'false' && tg.vibrate === 'false' && tg.store && tg.store.sound === false && tg.store.vibrate === false,
    toggled
  );
  await openRoute('game/whale-eater', '.mod-whale-eater');
  const persisted = await js(`JSON.stringify({
    sound: document.querySelector('#mod-we-sound').getAttribute('aria-pressed'),
    vibrate: document.querySelector('#mod-we-vibrate').getAttribute('aria-pressed'),
    best: document.querySelector('#mod-we-best').textContent.trim()
  })`);
  const pr = JSON.parse(persisted);
  check(
    '重进模块：音效 / 震动关闭状态与最高质量保持',
    pr.sound === 'false' && pr.vibrate === 'false' && Number(pr.best) >= 120,
    persisted
  );
  await js(`document.querySelector('#mod-we-sound').click(); document.querySelector('#mod-we-vibrate').click(); true`);
  await sleep(100);
  check('音效 / 震动可重新打开', (await js(`document.querySelector('#mod-we-sound').getAttribute('aria-pressed') === 'true' && document.querySelector('#mod-we-vibrate').getAttribute('aria-pressed') === 'true'`)) === true);

  /* ======================================================================
     4. 320 极窄屏 / 844×390 横屏：一屏适配与横向溢出
     ====================================================================== */
  await t.setViewport(320, 568, { mobile: true, touch: true, dpr: 2 });
  await openRoute('game/whale-eater', '.mod-whale-eater');
  const fit320 = await rootFit();
  const start320 = await js(`(() => { const b = document.querySelector('#mod-we-start').getBoundingClientRect(); return JSON.stringify({ h: Math.round(b.height), w: Math.round(b.width) }); })()`);
  check(
    '320×568：一屏内、无横向溢出、启动键 44px',
    fit320.top >= 0 && fit320.bottom <= fit320.vh + 1 && fit320.overflowX <= 0
      && fit320.hudOverflow <= 1 && JSON.parse(start320).h >= 44,
    JSON.stringify({ fit320, start320 })
  );

  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await openRoute('game/whale-eater', '.mod-whale-eater');
  const fitLand = await rootFit();
  check(
    '844×390 横屏：模块高度收进视口一屏内、舞台仍可操作、无横向溢出',
    fitLand.top >= 0 && fitLand.bottom <= fitLand.vh + 1 && fitLand.overflowX <= 0
      && fitLand.canvasH >= 150 && fitLand.stageW >= 480,
    JSON.stringify(fitLand)
  );
  await js(`document.querySelector('#mod-we-start').click(); true`);
  await sleep(260);
  const landPlay = await js(`JSON.stringify(window.__whaleEaterDebug.snapshot())`);
  check('横屏可启动运行', JSON.parse(landPlay).state === 'active', landPlay);

  /* ======================================================================
     5. 减弱动效：待机 / 过载静态降级
     ====================================================================== */
  await t.setReducedMotion(true);
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openRoute('game/whale-eater', '.mod-whale-eater');
  const rm = await js(`(() => {
    const root = document.querySelector('.mod-whale-eater');
    const state = { mq: matchMedia('(prefers-reduced-motion: reduce)').matches };
    document.querySelector('#mod-we-start').click();
    return JSON.stringify(state);
  })()`);
  await sleep(160);
  const rmTurn = await js(`(() => {
    const c = document.querySelector('.mod-we-canvas');
    const b = c.getBoundingClientRect();
    const ev = (type, x, y) => c.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: b.left + x, clientY: b.top + y,
      pointerId: 12, pointerType: 'touch', isPrimary: true, button: 0
    }));
    ev('pointerdown', b.width * 0.18, b.height * 0.22);
    const snap = window.__whaleEaterDebug.advance(0.05);
    ev('pointerup', b.width * 0.18, b.height * 0.22);
    window.__whaleEaterDebug.clearItems();
    return JSON.stringify(snap);
  })()`);
  const rmt = JSON.parse(rmTurn || 'null');
  check(
    '减弱动效：直接翻朝向，不做俯仰倾斜也不做压扁回弹',
    rmt && rmt.facing === -1 && rmt.pitchDeg === 0 && rmt.squash === 1,
    String(rmTurn)
  );
  await js(`window.__whaleEaterDebug.grantMass(60); true`);
  await sleep(80);
  const rmOver = await js(`JSON.stringify({
    mq: matchMedia('(prefers-reduced-motion: reduce)').matches,
    clsOverload: document.querySelector('.mod-whale-eater').classList.contains('is-overload'),
    tearDisplay: getComputedStyle(document.querySelector('.mod-we-tear')).display,
    flashDisplay: getComputedStyle(document.querySelector('.mod-we-flash')).display,
    rowDuration: getComputedStyle(document.querySelector('.mod-we-overload-row')).animationDuration
  })`);
  const rmo = JSON.parse(rmOver);
  check(
    '减弱动效：过载仍出印章，撕裂条与白闪隐藏、刷屏行静态',
    rmo.mq === true && rmo.clsOverload === true && rmo.tearDisplay === 'none' && rmo.flashDisplay === 'none'
      && (rmo.rowDuration === '0.001ms' || parseFloat(rmo.rowDuration) <= 0.01),
    rmOver
  );
  await t.setReducedMotion(false);

  code = 0;
} catch (err) {
  console.error('TEST CRASH', err);
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
