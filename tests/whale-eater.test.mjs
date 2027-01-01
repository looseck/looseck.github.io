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
    const iconBtns = [...document.querySelectorAll('.mod-we-keys .mod-we-iconbtn')].map((el) => {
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
  await js(`window.__whaleEaterDebug.disableBoss(); true`);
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
  await js(`window.__whaleEaterDebug.disableBoss(); true`);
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
    window.__whaleEaterDebug.disableBoss();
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
  await js(`window.__whaleEaterDebug.grantMass(30); true`);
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

  await js(`window.__whaleEaterDebug.grantMass(66); true`);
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

  await js(`window.__whaleEaterDebug.grantMass(96); window.__whaleEaterDebug.teleport(172, 320); true`);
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
    '过载结束后进入赛博鲲：四周边缘暂不弹出，需先吞掉当前 BOSS',
    eo.snap.stage === 3 && eo.snap.edgePhase === false && eo.snap.edgesRemaining === 0
      && !eo.edgeAttr && eo.clsOverload === false && eo.overlayHidden === true,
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
      && re.snap.state === 'over' && Number(re.mass) >= 192 && re.stage === '赛博鲲'
      && re.store && re.store.bestMass >= 192 && re.store.bestStage === 3,
    result
  );

  await js(`document.querySelector('#mod-we-again').click(); true`);
  await sleep(260);
  await js(`window.__whaleEaterDebug.disableBoss(); true`);
  const again = await js(`JSON.stringify({
    snap: window.__whaleEaterDebug.snapshot(),
    resultOpen: document.querySelector('#mod-we-result-dialog').open,
    standbyDisplay: getComputedStyle(document.querySelector('#mod-we-standby')).display
  })`);
  const ag = JSON.parse(again);
  check(
    '再吞一局：重新进入 active、质量清零、结算关闭且保留最高纪录',
    ag.snap.state === 'active' && ag.snap.stage === 0 && ag.snap.mass < 5 && ag.resultOpen === false
      && ag.standbyDisplay === 'none' && ag.snap.bestMass >= 192,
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
    sb.snap.state === 'idle' && sb.standbyDisplay !== 'none' && sb.standbyStage === '赛博鲲' && Number(sb.bestText) >= 192,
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
    pr.sound === 'false' && pr.vibrate === 'false' && Number(pr.best) >= 192,
    persisted
  );
  await js(`document.querySelector('#mod-we-sound').click(); document.querySelector('#mod-we-vibrate').click(); true`);
  await sleep(100);
  check('音效 / 震动可重新打开', (await js(`document.querySelector('#mod-we-sound').getAttribute('aria-pressed') === 'true' && document.querySelector('#mod-we-vibrate').getAttribute('aria-pressed') === 'true'`)) === true);

  /* ======================================================================
     3.5 图鉴 / 四只 BOSS / 入场预警 / 解锁吞噬链 / 评级结算
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await js(`localStorage.removeItem('mod-whale-eater-v1'); true`);
  await openRoute('game/whale-eater', '.mod-whale-eater');
  await js(`window.__weSafe = () => {
    const c = document.querySelector('.mod-we-canvas').getBoundingClientRect();
    window.__whaleEaterDebug.teleport(c.width * 0.5, c.height * 0.82);
    return true;
  };
  window.__weEvolve = (target) => {
    const d = window.__whaleEaterDebug;
    const cur = d.snapshot().mass;
    if (cur < target) d.grantMass(target - cur);
    return d.snapshot().mass;
  }; true`);

  const codexStandby = await js(`(() => {
    document.querySelector('#mod-we-standby-codex').click();
    const d = document.querySelector('#mod-we-codex-dialog');
    const body = document.querySelector('.mod-we-codex-body');
    const panel = d.querySelector('.mod-we-codex-panel').getBoundingClientRect();
    const cards = [...document.querySelectorAll('.mod-we-codex-card')];
    return JSON.stringify({
      open: d.open,
      count: document.querySelector('#mod-we-codex-count').textContent.trim(),
      cardCount: cards.length,
      locked: cards.filter((c) => c.classList.contains('is-locked')).length,
      allUnknown: cards.every((c) => c.querySelector('.mod-we-codex-name').textContent.trim() === '???'),
      tabJunk: document.querySelector('#mod-we-codex-junk-count').textContent.trim(),
      tabBoss: document.querySelector('#mod-we-codex-boss-count').textContent.trim(),
      overflowX: body.scrollWidth - body.clientWidth,
      panelTop: Math.round(panel.top), panelBottom: Math.round(panel.bottom), panelW: Math.round(panel.width),
      vw: window.innerWidth, vh: window.innerHeight,
      radius: getComputedStyle(d.querySelector('.mod-we-codex-panel')).borderRadius,
      docOverflow: document.documentElement.style.overflow,
      focusId: document.activeElement && document.activeElement.id
    });
  })()`);
  const cs = JSON.parse(codexStandby);
  check(
    '待机屏图鉴入口：弹层打开、14 条小垃圾 + 4 条 BOSS、未收录统一 ???、无横向溢出且锁滚动',
    cs.open === true && cs.count === '0 / 18' && cs.cardCount === 14 && cs.locked === 14 && cs.allUnknown
      && cs.tabJunk === '0/14' && cs.tabBoss === '0/4' && cs.overflowX <= 1
      && cs.panelTop >= 0 && cs.panelBottom <= cs.vh + 1 && cs.panelW <= cs.vw
      && cs.radius === '0px' && cs.docOverflow === 'hidden' && cs.focusId === 'mod-we-codex-close',
    codexStandby
  );

  const codexFloat = await js(`(() => {
    const dlg = document.querySelector('#mod-we-codex-dialog');
    const body = document.querySelector('.mod-we-codex-body');
    const panel = document.querySelector('.mod-we-codex-panel');
    const card = document.querySelector('.mod-we-codex-card[data-key="floppy"]');
    body.scrollTop = 0;
    const before = { sh: body.scrollHeight, st: body.scrollTop, cardTop: Math.round(card.getBoundingClientRect().top) };
    card.click();
    const layer = document.querySelector('#mod-we-codex-detail-layer');
    const detail = document.querySelector('#mod-we-codex-detail');
    const dr = detail.getBoundingClientRect();
    const open = {
      layerHidden: layer.hidden, detailHidden: detail.hidden, layerPos: getComputedStyle(layer).position,
      panelInert: panel.inert, focusBack: Boolean(document.activeElement && document.activeElement.classList.contains('mod-we-codex-back')),
      detailName: detail.querySelector('.mod-we-codex-detail-name').textContent,
      sh: body.scrollHeight, st: body.scrollTop, cardTopDiff: Math.abs(Math.round(card.getBoundingClientRect().top) - before.cardTop),
      centeredX: Math.abs((dr.left + dr.right) / 2 - innerWidth / 2) <= 2,
      centeredY: Math.abs((dr.top + dr.bottom) / 2 - innerHeight / 2) <= 4,
      inside: dr.top >= 0 && dr.bottom <= innerHeight + 1 && dr.left >= 0 && dr.right <= innerWidth + 1
    };
    dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    const afterCancel = {
      dialogOpen: dlg.open, layerHidden: layer.hidden, detailHidden: detail.hidden,
      panelInert: panel.inert, focusCard: document.activeElement === card
    };
    card.click();
    detail.querySelector('.mod-we-codex-back').click();
    const afterBack = { layerHidden: layer.hidden, detailHidden: detail.hidden, panelInert: panel.inert, focusCard: document.activeElement === card };
    return JSON.stringify({ before, open, afterCancel, afterBack });
  })()`);
  const cf = JSON.parse(codexFloat);
  check(
    '图鉴详情改为悬浮弹层：覆盖在面板之上居中显示、列表不位移不增高滚动条、面板 inert，Esc/关闭后焦点归还卡片',
    cf.open.layerHidden === false && cf.open.detailHidden === false && cf.open.layerPos === 'fixed'
      && cf.open.detailName === '???'
      && cf.open.panelInert === true && cf.open.focusBack === true
      && cf.open.sh === cf.before.sh && cf.open.st === cf.before.st && cf.open.cardTopDiff <= 1
      && cf.open.centeredX && cf.open.centeredY && cf.open.inside
      && cf.afterCancel.dialogOpen === true && cf.afterCancel.layerHidden === true && cf.afterCancel.detailHidden === true
      && cf.afterCancel.panelInert === false && cf.afterCancel.focusCard === true
      && cf.afterBack.layerHidden === true && cf.afterBack.detailHidden === true && cf.afterBack.panelInert === false && cf.afterBack.focusCard === true,
    codexFloat
  );

  const codexJunkDetail = await js(`(() => {
    const cards = [...document.querySelectorAll('.mod-we-codex-card')];
    const floppy = cards.find((c) => c.dataset.key === 'floppy');
    const hazard = cards.find((c) => c.dataset.key === 'hazard');
    floppy.click();
    const detail = document.querySelector('#mod-we-codex-detail');
    const first = {
      hidden: detail.hidden,
      text: detail.textContent.replace(/\\s+/g, ' ').trim(),
      hasIcon: Boolean(detail.querySelector('canvas.mod-we-codex-detail-canvas'))
    };
    detail.querySelector('.mod-we-codex-back').click();
    const backHidden = detail.hidden;
    return JSON.stringify({ first, backHidden, hazardSub: hazard.querySelector('.mod-we-codex-sub').textContent.trim() });
  })()`);
  const cjd = JSON.parse(codexJunkDetail);
  check(
    '小垃圾图鉴：锁定条目显示解锁提示与像素图标，返回按钮收起详情，残骸标注不可吞',
    cjd.first.hidden === false && cjd.first.hasIcon && cjd.first.text.includes('JUNK // UNKNOWN')
      && cjd.first.text.includes('尚未吞噬') && cjd.backHidden === true
      && cjd.hazardSub.includes('不可吞'),
    codexJunkDetail
  );

  const codexBossTab = await js(`(() => {
    document.querySelector('#mod-we-codex-tab-boss').click();
    const cards = [...document.querySelectorAll('.mod-we-codex-card')];
    const first = cards[0];
    first.click();
    const detail = document.querySelector('#mod-we-codex-detail');
    const out = {
      count: cards.length,
      allLocked: cards.every((c) => c.classList.contains('is-locked')),
      keys: cards.map((c) => c.dataset.key).join(','),
      detail: detail.textContent.replace(/\\s+/g, ' ').trim(),
      activeTab: document.querySelector('#mod-we-codex-tab-boss').classList.contains('is-active')
    };
    detail.querySelector('.mod-we-codex-back').click();
    document.querySelector('#mod-we-codex-close').click();
    out.openAfterClose = document.querySelector('#mod-we-codex-dialog').open;
    out.overflowAfterClose = document.documentElement.style.overflow;
    out.focusAfterClose = document.activeElement && document.activeElement.id;
    return JSON.stringify(out);
  })()`);
  const cbt = JSON.parse(codexBossTab);
  check(
    'BOSS 图鉴：4 只按顺序排列、锁定显示解锁条件与专属动作，关闭后归还焦点并恢复滚动',
    cbt.count === 4 && cbt.allLocked && cbt.keys === 'angler,shark,kraken,overlord'
      && cbt.detail.includes('报错鮟鱇') === false && cbt.detail.includes('解锁条件')
      && cbt.detail.includes('灯诱冲锋') && cbt.activeTab
      && cbt.openAfterClose === false && cbt.overflowAfterClose === '' && cbt.focusAfterClose === 'mod-we-standby-codex',
    codexBossTab
  );

  // 吃一个小垃圾 → 图鉴收录；暂停弹窗进图鉴 → 关闭后回到暂停并归还焦点
  await js(`document.querySelector('#mod-we-start').click(); true`);
  await sleep(200);
  const junkEat = await js(`(() => {
    const d = window.__whaleEaterDebug;
    d.disableBoss();
    d.clearItems();
    const s0 = d.snapshot();
    d.spawn('floppy', s0.x, s0.y);
    d.advance(0.04);
    const s1 = d.snapshot();
    const store = JSON.parse(localStorage.getItem('mod-whale-eater-v1') || 'null');
    return JSON.stringify({ s0: s0.mass, s1: s1.mass, c0: s0.codex.junk, codex: s1.codex, floppy: store && store.codex && store.codex.junk && store.codex.junk.floppy });
  })()`);
  const je = JSON.parse(junkEat);
  check(
    '吞噬小垃圾：质量 +3、图鉴写入软盘条目并累计次数、本地持久化',
    je.s1 === je.s0 + 3 && je.codex.junk === je.c0 + 1 && je.floppy && je.floppy.seen === true && je.floppy.count === 1,
    junkEat
  );

  const pauseCodex = await js(`(() => {
    document.querySelector('#mod-we-pause').click();
    const pauseBefore = document.querySelector('#mod-we-pause-dialog').open;
    document.querySelector('#mod-we-pause-codex').click();
    const codexOpen = document.querySelector('#mod-we-codex-dialog').open;
    const pauseWhileCodex = document.querySelector('#mod-we-pause-dialog').open;
    const card = document.querySelector('.mod-we-codex-card[data-key="floppy"]');
    const unlocked = !card.classList.contains('is-locked');
    card.click();
    const detailEl = document.querySelector('#mod-we-codex-detail');
    const detail = detailEl.textContent.replace(/\\s+/g, ' ').trim();
    const detailName = detailEl.querySelector('.mod-we-codex-detail-name').textContent.trim();
    document.querySelector('.mod-we-codex-back').click();
    document.querySelector('#mod-we-codex-close').click();
    return JSON.stringify({
      pauseBefore, codexOpen, pauseWhileCodex, unlocked, detail, detailName,
      pauseAfter: document.querySelector('#mod-we-pause-dialog').open,
      codexAfter: document.querySelector('#mod-we-codex-dialog').open,
      focusId: document.activeElement && document.activeElement.id,
      state: window.__whaleEaterDebug.snapshot().state
    });
  })()`);
  const pc = JSON.parse(pauseCodex);
  check(
    '暂停弹窗进图鉴：来源弹窗暂时关闭，已收录条目显示名称与次数，关闭后恢复暂停并归还焦点',
    pc.pauseBefore === true && pc.codexOpen === true && pc.pauseWhileCodex === false
      && pc.unlocked === true && pc.detailName === '软盘' && pc.detail.includes('软盘') && pc.detail.includes('已吞噬 1 次')
      && pc.pauseAfter === true && pc.codexAfter === false && pc.focusId === 'mod-we-pause-codex' && pc.state === 'paused',
    pauseCodex
  );
  await js(`document.querySelector('#mod-we-resume').click(); true`);
  await sleep(160);

  // 重开一局，走四只 BOSS 的完整链条
  await js(`(() => {
    document.querySelector('#mod-we-pause').click();
    document.querySelector('#mod-we-pause-restart').click();
    document.querySelector('#mod-we-restart-confirm').click();
    window.__whaleEaterDebug.clearItems();
    return true;
  })()`);
  await sleep(160);

  const warn1 = await js(`(() => {
    const d = window.__whaleEaterDebug;
    d.clearItems();
    d.advance(1.1);
    const snap = d.snapshot();
    const alert = document.querySelector('#mod-we-bossalert');
    return JSON.stringify({
      snap, hidden: alert.hidden, side: alert.dataset.side,
      name: document.querySelector('#mod-we-bossalert-name').textContent.trim(),
      kicker: alert.querySelector('.mod-we-bossalert-kicker').textContent.trim()
    });
  })()`);
  const w1 = JSON.parse(warn1);
  check(
    'BOSS 入场预警：开场约 1 秒后出 WARNING 与方向警戒条、显示 ERROR_ANGLER',
    w1.snap.state === 'active' && w1.snap.boss === null && w1.snap.bossWarning > 0
      && w1.snap.bossWarningVisible === true && w1.hidden === false
      && w1.name === 'BOSS INBOUND // ERROR_ANGLER' && w1.kicker === '! WARNING !'
      && ['0', '1', '2', '3'].includes(w1.side),
    warn1
  );

  const spawn1 = await js(`(() => {
    const d = window.__whaleEaterDebug;
    d.advance(1.25);
    const mid = d.snapshot();
    d.advance(0.5);
    const end = d.snapshot();
    const alert = document.querySelector('#mod-we-bossalert');
    return JSON.stringify({ mid: { boss: mid.boss, warning: mid.bossWarning, visible: mid.bossWarningVisible }, end, alertHidden: alert.hidden });
  })()`);
  const sp1 = JSON.parse(spawn1);
  check(
    '预警结束 BOSS 入场：先进入 entering 再变 active，锁定态不可吞，预警条隐藏',
    sp1.mid.boss && sp1.mid.boss.id === 'angler' && sp1.mid.boss.phase === 'entering' && sp1.mid.visible === false
      && sp1.end.boss && sp1.end.boss.id === 'angler' && sp1.end.boss.phase === 'active' && sp1.end.boss.locked === true
      && sp1.alertHidden === true,
    spawn1
  );

  const lockedHit = await js(`(() => {
    const d = window.__whaleEaterDebug;
    const s = d.snapshot();
    d.teleport(s.boss.x, s.boss.y);
    d.advance(0.016);
    const after = d.snapshot();
    window.__weSafe();
    return JSON.stringify({
      before: { hits: s.stats.hits, mass: s.mass },
      after: { hits: after.stats.hits, mass: after.mass, bossStill: Boolean(after.boss), bossId: after.boss && after.boss.id },
      feed: document.querySelector('#mod-we-feed').textContent
    });
  })()`);
  const lh = JSON.parse(lockedHit);
  check(
    '锁定态 BOSS 撞到主角：扣 2 质量（不低于阶段门槛）、受击 +1、BOSS 不会被吞噬',
    lh.after.hits === lh.before.hits + 1 && lh.after.mass === Math.max(0, lh.before.mass - 2)
      && lh.after.bossStill === true && lh.after.bossId === 'angler' && lh.feed.includes('ERROR_ANGLER'),
    lockedHit
  );

  const anglerAction = await js(`(() => {
    const d = window.__whaleEaterDebug;
    const c = document.querySelector('.mod-we-canvas').getBoundingClientRect();
    d.setBossPos(180, 130);
    d.teleport(180, c.height * 0.82);
    d.advance(0.02);
    const start = d.triggerBossAction();
    d.advance(0.85);
    const charging = d.snapshot().boss;
    d.advance(0.55);
    const after = d.snapshot().boss;
    return JSON.stringify({ start: start.action, charging: charging.action, chargingT: charging.actionT, after: after.action });
  })()`);
  const aa = JSON.parse(anglerAction);
  check(
    '报错鮟鱇专属动作：0.8s 灯诱冲锋前摇（chargeTele）→ 冲锋（charge）→ 撞墙眩晕（stunned）',
    aa.start === 'chargeTele' && aa.charging === 'charge' && aa.chargingT > 0 && aa.chargingT <= 0.55 && aa.after === 'stunned',
    anglerAction
  );

  // 进化到幼鲸 → 解锁并吞掉鮟鱇
  await js(`window.__weSafe(); window.__weEvolve(30); true`);
  await sleep(60);
  await js(`document.querySelector('#mod-we-pause').click(); true`);
  await sleep(50);
  await js(`document.querySelector('#mod-we-resume').click(); true`);
  await sleep(260);
  const anglerUnlock = await js(`(() => {
    const d = window.__whaleEaterDebug;
    const s = d.snapshot();
    const bossStill = Boolean(s.boss);
    let eaten = null;
    if (bossStill) {
      d.clearItems();
      d.teleport(s.boss.x, s.boss.y);
      eaten = d.advance(0.05);
    }
    const after = d.snapshot();
    window.__weSafe();
    const store = JSON.parse(localStorage.getItem('mod-whale-eater-v1') || 'null');
    return JSON.stringify({
      pre: { stage: s.stage, locked: s.boss && s.boss.locked, id: s.boss && s.boss.id, mass: s.mass },
      post: { boss: after.boss, bossIndex: after.bossIndex, mass: after.mass, bossesEaten: after.stats.bossesEaten, codex: after.codex },
      angler: store && store.codex && store.codex.bosses && store.codex.bosses.angler
    });
  })()`);
  const au = JSON.parse(anglerUnlock);
  check(
    '进化到幼鲸解锁鮟鱇：锁定解除，吞掉后 +8 质量、统计 +1、写入 BOSS 图鉴与最快用时',
    au.pre.stage === 1 && au.pre.id === 'angler' && au.pre.locked === false
      && au.post.boss === null && au.post.bossIndex === 1 && au.post.mass === au.pre.mass + 8
      && au.post.bossesEaten === 1 && au.post.codex.bosses === 1
      && au.angler && au.angler.seen === true && au.angler.count === 1 && typeof au.angler.bestSec === 'number',
    anglerUnlock
  );

  // 下一只垃圾鲨：预警名、锁定态、专属动作
  const sharkWarn = await js(`(() => {
    const d = window.__whaleEaterDebug;
    d.advance(0.4);
    return JSON.stringify({
      warning: d.snapshot().bossWarningVisible,
      name: document.querySelector('#mod-we-bossalert-name').textContent.trim()
    });
  })()`);
  check('吞掉当前 BOSS 后下一只排队登场：预警显示 ERROR_ANGLER 之后的 BUG_SHARK', JSON.parse(sharkWarn).warning === true && JSON.parse(sharkWarn).name === 'BOSS INBOUND // BUG_SHARK', sharkWarn);
  const sharkSpawn = await js(`(() => {
    const d = window.__whaleEaterDebug;
    const c = document.querySelector('.mod-we-canvas').getBoundingClientRect();
    d.advance(1.25); d.advance(0.5);
    const s = d.snapshot();
    d.setBossPos(180, 130);
    d.teleport(180, c.height * 0.82);
    d.advance(0.02);
    const act = d.triggerBossAction();
    d.advance(0.45);
    const sucking = d.snapshot().boss;
    d.advance(1.35);
    const after = d.snapshot().boss;
    window.__weSafe();
    return JSON.stringify({ boss: s.boss && { id: s.boss.id, phase: s.boss.phase, locked: s.boss.locked }, act, sucking, after });
  })()`);
  const shs = JSON.parse(sharkSpawn);
  check(
    '垃圾鲨：幼鲸阶段仍锁定，专属动作 0.4s 前摇（suctionTele）→ 垃圾旋涡（suction）→ 收招（idle）',
    shs.boss && shs.boss.id === 'shark' && shs.boss.phase === 'active' && shs.boss.locked === true
      && String(shs.act && shs.act.action).startsWith('suction')
      && shs.sucking.action === 'suction' && shs.sucking.actionT > 0
      && shs.after.action === 'idle',
    sharkSpawn
  );

  // 进化到利维坦 → 解锁吞鲨
  await js(`window.__weSafe(); window.__weEvolve(96); true`);
  await sleep(60);
  await js(`document.querySelector('#mod-we-pause').click(); true`);
  await sleep(50);
  await js(`document.querySelector('#mod-we-resume').click(); true`);
  await sleep(320);
  const sharkUnlock = await js(`(() => {
    const d = window.__whaleEaterDebug;
    let s = d.snapshot();
    if (!s.boss) return JSON.stringify({ error: 'no boss', s });
    const locked = s.boss.locked;
    const stage = s.stage;
    d.clearItems();
    d.teleport(s.boss.x, s.boss.y);
    d.advance(0.05);
    const after = d.snapshot();
    window.__weSafe();
    return JSON.stringify({
      stage, locked, id: s.boss.id, massBefore: s.mass,
      after: { boss: after.boss, bossIndex: after.bossIndex, mass: after.mass, bossesEaten: after.stats.bossesEaten, codex: after.codex }
    });
  })()`);
  const su = JSON.parse(sharkUnlock);
  check(
    '进化到利维坦解锁垃圾鲨：吞掉后 +12 质量、BOSS 图鉴收录 2 只',
    su.stage === 2 && su.id === 'shark' && su.locked === false
      && su.after.boss === null && su.after.bossIndex === 2 && su.after.mass === su.massBefore + 12
      && su.after.bossesEaten === 2 && su.after.codex.bosses === 2,
    sharkUnlock
  );

  // 下一只防火墙乌贼
  const krakenWarn = await js(`(() => {
    const d = window.__whaleEaterDebug;
    d.advance(0.4);
    return JSON.stringify({ warning: d.snapshot().bossWarningVisible, name: document.querySelector('#mod-we-bossalert-name').textContent.trim() });
  })()`);
  check('第三只 BOSS 预警：FIREWALL_KRAKEN', JSON.parse(krakenWarn).warning === true && JSON.parse(krakenWarn).name === 'BOSS INBOUND // FIREWALL_KRAKEN', krakenWarn);
  const krakenSpawn = await js(`(() => {
    const d = window.__whaleEaterDebug;
    const c = document.querySelector('.mod-we-canvas').getBoundingClientRect();
    d.advance(1.25); d.advance(0.5);
    const s = d.snapshot();
    d.setBossPos(180, 130);
    d.teleport(180, c.height * 0.82);
    d.advance(0.02);
    const act = d.triggerBossAction();
    d.advance(0.75);
    const shield = d.snapshot();
    d.advance(1.55);
    const after = d.snapshot();
    window.__weSafe();
    return JSON.stringify({
      boss: s.boss && { id: s.boss.id, phase: s.boss.phase, locked: s.boss.locked },
      act, shieldAction: shield.boss.action, shieldT: shield.boss.actionT, shieldProjectiles: shield.projectiles,
      afterAction: after.boss.action
    });
  })()`);
  const ks = JSON.parse(krakenSpawn);
  check(
    '防火墙乌贼：利维坦阶段仍锁定，专属动作 0.7s 举盾前摇（shieldTele）→ 正面盾 + 3 枚慢弹（shield）→ 收招',
    ks.boss && ks.boss.id === 'kraken' && ks.boss.phase === 'active' && ks.boss.locked === true
      && String(ks.act && ks.act.action).startsWith('shield')
      && ks.shieldAction === 'shield' && ks.shieldT > 0 && ks.shieldProjectiles >= 1
      && ks.afterAction === 'idle',
    krakenSpawn
  );

  // 进化到赛博鲲 → 解锁吞乌贼
  await js(`window.__weSafe(); window.__weEvolve(192); true`);
  await sleep(60);
  await js(`document.querySelector('#mod-we-pause').click(); true`);
  await sleep(50);
  await js(`document.querySelector('#mod-we-resume').click(); true`);
  await sleep(420);
  const krakenUnlock = await js(`(() => {
    const d = window.__whaleEaterDebug;
    let s = d.snapshot();
    if (!s.boss) return JSON.stringify({ error: 'no boss', s });
    const info = {
      stage: s.stage, locked: s.boss.locked, id: s.boss.id, massBefore: s.mass,
      edgePhase: s.edgePhase, edgesRemaining: s.edgesRemaining,
      edgeAttr: document.querySelector('.mod-whale-eater').dataset.edge || ''
    };
    d.clearItems();
    d.teleport(s.boss.x, s.boss.y);
    d.advance(0.05);
    const after = d.snapshot();
    window.__weSafe();
    info.after = {
      boss: after.boss, bossIndex: after.bossIndex, mass: after.mass,
      bossesEaten: after.stats.bossesEaten, codex: after.codex,
      edgePhase: after.edgePhase, edgeDelay: after.edgeDelay, edgesRemaining: after.edgesRemaining,
      edgeAttr: document.querySelector('.mod-whale-eater').dataset.edge || ''
    };
    return JSON.stringify(info);
  })()`);
  const ku = JSON.parse(krakenUnlock);
  check(
    '进化到赛博鲲解锁防火墙乌贼：吞掉前边缘不提前弹出；吞掉后 +16 质量、BOSS 图鉴收录 3 只，边缘延迟后触发',
    ku.stage === 3 && ku.id === 'kraken' && ku.locked === false
      && ku.edgePhase === false && ku.edgesRemaining === 0 && ku.edgeAttr === ''
      && ku.after.boss === null && ku.after.bossIndex === 3 && ku.after.mass === ku.massBefore + 16
      && ku.after.bossesEaten === 3 && ku.after.codex.bosses === 3
      && ku.after.edgePhase === false && ku.after.edgesRemaining === 0 && ku.after.edgeAttr === ''
      && ku.after.edgeDelay > 0,
    krakenUnlock
  );

  // 最终 BOSS 终端母体：吞掉防火墙乌贼后四周边缘才弹出；未吞完边缘保持锁定；吞完 32 块破防但不直接结算；吞掉才结算
  const overlordWarn = await js(`(() => {
    const d = window.__whaleEaterDebug;
    d.advance(0.4);
    const s = d.snapshot();
    return JSON.stringify({
      warning: s.bossWarningVisible,
      name: document.querySelector('#mod-we-bossalert-name').textContent.trim(),
      edgePhase: s.edgePhase,
      edgesRemaining: s.edgesRemaining,
      edgeAttr: document.querySelector('.mod-whale-eater').dataset.edge || ''
    });
  })()`);
  const ow = JSON.parse(overlordWarn);
  check(
    '吞掉当前 BOSS 防火墙乌贼后：四周 32 块屏幕边缘才弹出并接入吞噬',
    ow.edgePhase === true && ow.edgesRemaining === 32 && ow.edgeAttr === 'active',
    overlordWarn
  );
  check('最终 BOSS 预警：CORE_OVERLORD', ow.warning === true && ow.name === 'BOSS INBOUND // CORE_OVERLORD', overlordWarn);
  const overlordSpawn = await js(`(() => {
    const d = window.__whaleEaterDebug;
    const c = document.querySelector('.mod-we-canvas').getBoundingClientRect();
    d.advance(1.25); d.advance(0.5);
    const s = d.snapshot();
    d.setBossPos(180, 130);
    d.teleport(180, c.height * 0.82);
    d.advance(0.02);
    const before = d.snapshot().boss;
    const act = d.triggerBossAction();
    d.advance(0.45);
    const after = d.snapshot();
    window.__weSafe();
    return JSON.stringify({
      boss: s.boss && { id: s.boss.id, phase: s.boss.phase, locked: s.boss.locked },
      finalUnlocked: s.finalUnlocked, act, before: { x: before.x, y: before.y },
      after: { action: after.boss && after.boss.action, x: after.boss && after.boss.x, y: after.boss && after.boss.y, pulses: after.pulses }
    });
  })()`);
  const os = JSON.parse(overlordSpawn);
  check(
    '终端母体：未吞完边缘前锁定不可吞，专属动作 0.4s 故障前摇（glitchTele）→ 瞬移 + 原地脉冲',
    os.boss && os.boss.id === 'overlord' && os.boss.phase === 'active' && os.boss.locked === true
      && os.finalUnlocked === false && String(os.act && os.act.action).startsWith('glitch')
      && os.after.action === 'idle'
      && (Math.abs(os.after.x - os.before.x) > 20 || Math.abs(os.after.y - os.before.y) > 20)
      && os.after.pulses >= 1,
    overlordSpawn
  );

  const overlordBreak = await js(`(() => {
    const d = window.__whaleEaterDebug;
    d.clearEdgesForFinal();
    const s = d.snapshot();
    return JSON.stringify({
      state: s.state, finalUnlocked: s.finalUnlocked, locked: s.boss && s.boss.locked,
      edgesRemaining: s.edgesRemaining, edgeChunks: s.stats.edgeChunks,
      resultOpen: document.querySelector('#mod-we-result-dialog').open
    });
  })()`);
  const ob = JSON.parse(overlordBreak);
  check(
    '吞完 32 块边缘：最终 BOSS 破防解锁但暂不结算，等待玩家吞掉它',
    ob.state === 'active' && ob.finalUnlocked === true && ob.locked === false
      && ob.edgesRemaining === 0 && ob.edgeChunks === 32 && ob.resultOpen === false,
    overlordBreak
  );

  const finalEat = await js(`(() => {
    const d = window.__whaleEaterDebug;
    const s = d.snapshot();
    d.teleport(s.boss.x, s.boss.y);
    d.advance(0.05);
    const end = d.snapshot();
    const hits = end.stats.hits;
    const expectRank = hits === 0 ? 'S' : hits <= 2 ? 'A' : 'B';
    const store = JSON.parse(localStorage.getItem('mod-whale-eater-v1') || 'null');
    return JSON.stringify({
      end: { state: end.state, boss: end.boss, stats: end.stats, codex: end.codex, mass: end.mass },
      result: {
        open: document.querySelector('#mod-we-result-dialog').open,
        rank: document.querySelector('#mod-we-result-rank').textContent.trim(),
        rankAttr: document.querySelector('#mod-we-result-rank').dataset.rank,
        recordHidden: document.querySelector('#mod-we-result-record').hidden,
        record: document.querySelector('#mod-we-result-record').textContent.trim(),
        mass: document.querySelector('#mod-we-result-mass').textContent.trim(),
        boss: document.querySelector('#mod-we-result-boss').textContent.trim(),
        hits: document.querySelector('#mod-we-result-hits').textContent.trim(),
        edges: document.querySelector('#mod-we-result-edges').textContent.trim(),
        junk: document.querySelector('#mod-we-result-junk').textContent.trim(),
        codex: document.querySelector('#mod-we-result-codex').textContent.trim()
      },
      expectRank, expectRankText: 'RANK ' + expectRank,
      overlordCodex: store && store.codex && store.codex.bosses && store.codex.bosses.overlord
    });
  })()`);
  const fe = JSON.parse(finalEat);
  check(
    '吞掉终端母体触发结算：4/4 BOSS、32/32 边缘、评级与数据齐全、图鉴 4 只 BOSS 收录',
    fe.end.state === 'over' && fe.end.boss === null && fe.end.stats.bossesEaten === 4
      && fe.result.open === true && fe.result.rank === fe.expectRankText && fe.result.rankAttr === fe.expectRank
      && fe.result.recordHidden === false && fe.result.record.includes('NEW RECORD')
      && fe.result.boss === '4 / 4' && fe.result.edges === '32 / 32'
      && fe.result.hits === `${fe.end.stats.hits} 次`
      && fe.result.codex === `${fe.end.codex.total} / 18` && fe.end.codex.total >= 5
      && fe.overlordCodex && fe.overlordCodex.seen === true,
    finalEat
  );

  // 评级 S / A / B 确定性：新开一局分别 0 / 1 / 3 次受击后用快捷结算验证
  async function againRun() {
    await js(`document.querySelector('#mod-we-again').click(); true`);
    await sleep(200);
    await js(`window.__whaleEaterDebug.disableBoss(); window.__whaleEaterDebug.clearItems(); true`);
  }
  async function rankAfterHits(three) {
    await againRun();
    for (let i = 0; i < three; i += 1) {
      if (i > 0) await js(`window.__whaleEaterDebug.advance(0.7); true`);
      await js(`window.__whaleEaterDebug.forceHit(); true`);
    }
    return js(`(() => {
      const d = window.__whaleEaterDebug;
      d.consumeAllEdges();
      const s = d.snapshot();
      return JSON.stringify({
        hits: s.stats.hits, state: s.state,
        rank: document.querySelector('#mod-we-result-rank').textContent.trim(),
        attr: document.querySelector('#mod-we-result-rank').dataset.rank,
        open: document.querySelector('#mod-we-result-dialog').open
      });
    })()`);
  }
  const rankA = JSON.parse(await rankAfterHits(1));
  check('结算评级 A：受击 1–2 次', rankA.hits === 1 && rankA.rank === 'RANK A' && rankA.attr === 'A' && rankA.open === true, JSON.stringify(rankA));
  const rankB = JSON.parse(await rankAfterHits(3));
  check('结算评级 B：受击 3 次及以上', rankB.hits === 3 && rankB.rank === 'RANK B' && rankB.attr === 'B' && rankB.open === true, JSON.stringify(rankB));
  const rankS = JSON.parse(await rankAfterHits(0));
  check('结算评级 S：全程无伤', rankS.hits === 0 && rankS.rank === 'RANK S' && rankS.attr === 'S' && rankS.open === true, JSON.stringify(rankS));

  await js(`document.querySelector('#mod-we-to-standby').click(); true`);
  await sleep(240);
  const bossCodexDone = await js(`(() => {
    document.querySelector('#mod-we-standby-codex').click();
    document.querySelector('#mod-we-codex-tab-boss').click();
    const cards = [...document.querySelectorAll('.mod-we-codex-card')];
    const info = {
      locked: cards.filter((c) => c.classList.contains('is-locked')).length,
      count: document.querySelector('#mod-we-codex-count').textContent.trim(),
      bossCount: document.querySelector('#mod-we-codex-boss-count').textContent.trim(),
      junkCount: document.querySelector('#mod-we-codex-junk-count').textContent.trim()
    };
    const first = cards[0];
    first.click();
    info.detail = document.querySelector('#mod-we-codex-detail').textContent.replace(/\\s+/g, ' ').trim();
    info.badge = first.querySelector('.mod-we-codex-badge')?.textContent.trim() || '';
    document.querySelector('.mod-we-codex-back').click();
    document.querySelector('#mod-we-codex-close').click();
    return JSON.stringify(info);
  })()`);
  const bcd = JSON.parse(bossCodexDone);
  const junkSeen = parseInt(bcd.junkCount, 10);
  check(
    '通关后 BOSS 图鉴：4 只全部点亮、显示名称编号与最快用时、小垃圾残骸仍在图鉴',
    bcd.locked === 0 && bcd.bossCount === '4/4' && Number.isFinite(junkSeen) && junkSeen >= 1
      && bcd.count === `${junkSeen + 4} / 18` && bcd.badge.startsWith('×')
      && bcd.detail.includes('报错鮟鱇') && bcd.detail.includes('ERROR_ANGLER') && bcd.detail.includes('灯诱冲锋')
      && bcd.detail.includes('最快'),
    bossCodexDone
  );

  const evoGate = await js(`(() => {
    document.querySelector('#mod-we-start').click();
    const d = window.__whaleEaterDebug;
    d.disableBoss(); d.clearItems();
    const round = (v) => Math.round(Number(v) || 0);
    d.grantMass(27);
    let s = d.snapshot();
    d.spawn('errorwin', s.x, s.y);
    d.advance(0.03);
    s = d.snapshot();
    const evo1 = { stage: s.stage, mass: s.mass, lock: s.evoLocked, gate: s.gateBoss, cinematic: s.cinematic };
    document.querySelector('#mod-we-pause').click();
    document.querySelector('#mod-we-resume').click();
    s = d.snapshot();
    const lock1 = {
      stage: s.stage, mass: s.mass, lock: s.evoLocked, gate: s.gateBoss,
      evoAttr: document.querySelector('#mod-we-evo').dataset.locked,
      rootAttr: document.querySelector('.mod-whale-eater').dataset.evoLock || '',
      labels: [...document.querySelectorAll('.mod-we-seg-label')].map((e) => e.textContent).join(','),
      fill: document.querySelectorAll('.mod-we-seg-fill')[1].style.width,
      aria: document.querySelector('#mod-we-evo').getAttribute('aria-valuetext') || ''
    };
    d.clearItems();
    d.spawn('asteroid', s.x, s.y);
    d.advance(0.03);
    s = d.snapshot();
    const lockedEat1 = { mass: s.mass, junk: s.stats.junkCount, feed: document.querySelector('#mod-we-feed').textContent.trim() };
    d.clearItems();
    d.spawnBossNow('angler');
    d.advance(0.7);
    d.setBossPos(150, 140);
    d.teleport(150, 140);
    d.advance(0.03);
    s = d.snapshot();
    const afterAngler = { mass: s.mass, lock: s.evoLocked, gate: s.gateBoss, bossIndex: s.bossIndex, eaten: s.stats.bossesEaten, feed: document.querySelector('#mod-we-feed').textContent.trim() };
    d.clearItems();
    d.spawn('floppy', s.x, s.y);
    d.advance(0.03);
    s = d.snapshot();
    const unlockedEat1 = { mass: s.mass, lock: s.evoLocked };
    d.grantMass(95 - s.mass);
    d.clearItems();
    s = d.snapshot();
    d.spawn('errorwin', s.x, s.y);
    d.advance(0.03);
    s = d.snapshot();
    const evo2 = { stage: s.stage, mass: s.mass, lock: s.evoLocked, gate: s.gateBoss, cinematic: s.cinematic };
    document.querySelector('#mod-we-pause').click();
    document.querySelector('#mod-we-resume').click();
    s = d.snapshot();
    const lock2 = {
      stage: s.stage, mass: s.mass, lock: s.evoLocked, gate: s.gateBoss,
      labels: [...document.querySelectorAll('.mod-we-seg-label')].map((e) => e.textContent).join(','),
      fill: document.querySelectorAll('.mod-we-seg-fill')[2].style.width
    };
    d.clearItems();
    d.spawn('asteroid', s.x, s.y);
    d.advance(0.03);
    s = d.snapshot();
    const lockedEat2 = { mass: s.mass, junk: s.stats.junkCount };
    d.clearItems();
    d.spawnBossNow('shark');
    d.advance(0.7);
    d.setBossPos(150, 140);
    d.teleport(150, 140);
    d.advance(0.03);
    s = d.snapshot();
    const afterShark = { mass: s.mass, lock: s.evoLocked, bossIndex: s.bossIndex, eaten: s.stats.bossesEaten };
    d.clearItems();
    d.spawn('floppy', s.x, s.y);
    d.advance(0.03);
    s = d.snapshot();
    const unlockedEat2 = { mass: s.mass, lock: s.evoLocked };
    d.disableBoss(); d.clearItems();
    return JSON.stringify({ evo1, lock1, lockedEat1, afterAngler, unlockedEat1, evo2, lock2, lockedEat2, afterShark, unlockedEat2, roundCheck: round(1) });
  })()`);
  const eg = JSON.parse(evoGate);
  check(
    '阶段门槛 30 / 96 / 192 且进化不保留溢出：30 进化幼鲸、96 进化利维坦，质量钉在门槛',
    eg.evo1.stage === 1 && eg.evo1.mass === 30 && eg.evo1.gate === 'ERROR_ANGLER' && eg.evo1.cinematic === 'evolve'
      && eg.evo2.stage === 2 && eg.evo2.mass === 96 && eg.evo2.gate === 'BUG_SHARK' && eg.evo2.cinematic === 'overload',
    evoGate
  );
  check(
    '阶段 2 进度条 BOSS 锁：进化幼鲸后吃垃圾不加质量并提示 LOCKED、HUD 当前段显示 LOCK，吞掉鮟鱇 +8 后解锁、再吃垃圾恢复 +3',
    eg.lock1.lock === true && eg.lock1.gate === 'ERROR_ANGLER' && eg.lock1.evoAttr === 'true' && eg.lock1.rootAttr === '1'
      && eg.lock1.labels.includes('LOCK') && eg.lock1.fill === '0%' && eg.lock1.aria.includes('报错鮟鱇')
      && eg.lockedEat1.mass === 30 && eg.lockedEat1.junk >= 1 && eg.lockedEat1.feed.includes('LOCKED') && eg.lockedEat1.feed.includes('ERROR_ANGLER')
      && eg.afterAngler.mass === 38 && eg.afterAngler.lock === false && eg.afterAngler.gate === '' && eg.afterAngler.eaten === 1
      && eg.unlockedEat1.mass === 41 && eg.unlockedEat1.lock === false,
    evoGate
  );
  check(
    '阶段 3 进度条 BOSS 锁：进化利维坦后吃垃圾不加质量，吞掉垃圾鲨 +12 解锁后再吃垃圾恢复 +3',
    eg.lock2.lock === true && eg.lock2.gate === 'BUG_SHARK' && eg.lock2.fill === '0%' && eg.lock2.labels.includes('LOCK')
      && eg.lockedEat2.mass === 96 && eg.lockedEat2.junk > eg.lockedEat1.junk
      && eg.afterShark.mass === 108 && eg.afterShark.lock === false && eg.afterShark.eaten === 2
      && eg.unlockedEat2.mass === 111 && eg.unlockedEat2.lock === false,
    evoGate
  );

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
  await js(`window.__whaleEaterDebug.disableBoss(); true`);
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
    window.__whaleEaterDebug.disableBoss();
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
  await js(`window.__whaleEaterDebug.grantMass(96); true`);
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
