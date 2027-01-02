/**
 * 小蜜蜂 GALAXIAN（14 · GALAXIAN）回归 — 砖块游戏机方案 A：
 * 1. 纯逻辑核心：12×22 全宽战场、46 只蜂群原版编队（2 旗舰 + 6 红 + 8 紫 + 30 蓝）、
 *    10 列编队横移与打空停顿 120ms、经典 1 发 / 异变 2 发、外侧列脱队俯冲扫射与归位、
 *    旗舰捕获 3 列红护卫并带队俯冲、150 / 200 / 300 / 800 计分、飞行旗舰击毁停火 1.2s、
 *    护卫全灭旗舰逃跑继承下一波（上限 4）、狂暴蜂群连续俯冲、掉命复位与 7000 分奖命；
 * 2. 真机页面：铭牌 14 · GALAXIAN、全宽 LCD 点阵主战场 + 顶部两行 HUD + 底部状态条、
 *    待机 / 双模式 / 暂停 / 二次确认 / 结算层、实体键与键盘与画布手势、双模式独立最高分、
 *    经典单色低饱和 & 霓虹高精高饱和画面、减弱动效、离场清理；
 * 3. 布局：390 / 375 / 360 / 320 竖屏、844×390 横屏、1280 桌面一屏可玩、无横向溢出。
 * 运行：TEST_SHOTS_DIR=/tmp/galaxian-shots node tests/galaxian.test.mjs
 */
import * as core from '../modules/games/galaxian-core.js';
import { __test__ as gxUi } from '../modules/games/galaxian.js';
import { launchTestSite, sleep } from './helpers/browser.mjs';

const approx = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;
const j = (value) => JSON.stringify(value);

const t = await launchTestSite({ name: 'galaxian' });
let code = 1;

try {
  const { js, check, waitFor } = t;

  /* ======================================================================
     一、纯逻辑核心
     ====================================================================== */
  {
    check('核心常量：12×22 战场、每格 2×2 子像素、编队 10 列、初始偏移 1',
      core.COLS === 12 && core.ROWS === 22 && core.SUBCELL === 2
        && core.FORMATION_COLS === 10 && core.FORMATION_BASE_OFFSET === 1 && core.FORMATION_TOP === 1,
      j({ cols: core.COLS, rows: core.ROWS, sub: core.SUBCELL }));

    const g = core.createGame({ mode: 'classic', rng: core.createRng(7) });
    const events = core.drainEvents(g);
    const counts = { flagship: 0, red: 0, purple: 0, blue: 0 };
    g.enemies.forEach((e) => { counts[e.type] += 1; });
    check('经典开局：46 只蜂群 = 2 旗舰 + 6 红护卫 + 8 紫使者 + 30 蓝工蜂，3 条命、0 分、WAVE 1',
      g.status === 'playing' && g.phase === 'waveIn' && g.wave === 1 && g.waveTotal === 46
        && g.lives === 3 && g.score === 0 && g.enemies.length === 46
        && counts.flagship === 2 && counts.red === 6 && counts.purple === 8 && counts.blue === 30
        && g.player.x === 4.5 && g.player.y === 20 && g.player.w === 3 && g.player.h === 2,
      j({ phase: g.phase, counts, player: g.player }));
    check('开局事件含 waveStart（wave=1, total=46, flagships=2）',
      events.some((e) => e.type === 'waveStart' && e.wave === 1 && e.total === 46 && e.flagships === 2), j(events));

    const fl = g.enemies.filter((e) => e.type === 'flagship');
    check('编队 6 行梯形落位：旗舰第 0 行 col 4/5（y=1）、红护卫第 1 行 col 2–7（y=2）、紫使者第 2 行 col 1–8（y=3）、蓝工蜂 3–5 行 col 0–9（y=4–6）',
      fl.length === 2 && fl[0].col === 4 && fl[1].col === 5 && fl.every((e) => e.row === 0 && e.y === 1 && e.hasZone)
        && g.enemies.filter((e) => e.type === 'red').every((e) => e.row === 1 && e.col >= 2 && e.col <= 7 && e.y === 2)
        && g.enemies.filter((e) => e.type === 'purple').every((e) => e.row === 2 && e.col >= 1 && e.col <= 8 && e.y === 3)
        && g.enemies.filter((e) => e.type === 'blue').every((e) => e.row >= 3 && e.col >= 0 && e.col <= 9 && e.y === e.row + 1),
      j(g.enemies.slice(0, 8).map((e) => [e.type, e.col, e.row, e.x, e.y])));
    check('10 列编队在 12 列战场左右各留 1 格横移余量（offset 0–2）',
      core.FORMATION_OFFSET_MIN === 0 && core.FORMATION_OFFSET_MAX === 2
        && g.enemies.every((e) => e.x >= 0 && e.x + 1 <= core.COLS));

    core.step(g, core.WAVE_IN_MS - 1, {});
    const stillIn = g.phase === 'waveIn';
    core.step(g, 1, {});
    check('波次入场 1000ms：落位前不俯冲不开火；1000ms 后进入 wave 并设首次俯冲计时 2600ms',
      stillIn && g.phase === 'wave' && approx(g.diveTimerMs, 2600, 1) && g.bullets.length === 0
        && core.drainEvents(g).some((e) => e.type === 'waveReady'),
      j({ stillIn, phase: g.phase, diveTimer: g.diveTimerMs }));

    check('单发/双发上限：经典同屏 1 发、异变同屏 2 发；按键规格 蓝 2 / 紫 3 / 红 3 / 旗舰 3',
      core.getPlayerBulletCap(g) === 1 && core.getPlayerBulletCap({ mode: 'mutant' }) === 2
        && core.TYPE_SPECS.blue.shots === 2 && core.TYPE_SPECS.purple.shots === 3
        && core.TYPE_SPECS.red.shots === 3 && core.TYPE_SPECS.flagship.shots === 3);

    check('俯冲节奏：经典第 1 波 2600ms、每波 ×0.85；异变 ×0.8；同屏上限 经典 2/3/4/4…、异变 3/4/5/5…',
      approx(core.getDiveIntervalMs({ mode: 'classic', wave: 1 }), 2600, 0.01)
        && approx(core.getDiveIntervalMs({ mode: 'classic', wave: 2 }), 2600 * 0.85, 0.01)
        && approx(core.getDiveIntervalMs({ mode: 'mutant', wave: 1 }), 2600 * 0.8, 0.01)
        && core.getDiveCap({ mode: 'classic', wave: 1 }) === 2
        && core.getDiveCap({ mode: 'classic', wave: 2 }) === 3
        && core.getDiveCap({ mode: 'classic', wave: 3 }) === 4
        && core.getDiveCap({ mode: 'mutant', wave: 1 }) === 3
        && core.getDiveCap({ mode: 'mutant', wave: 2 }) === 4
        && core.getDiveCap({ mode: 'mutant', wave: 3 }) === 5,
      j({ c1: core.getDiveIntervalMs({ mode: 'classic', wave: 1 }), m1: core.getDiveIntervalMs({ mode: 'mutant', wave: 1 }) }));

    check('俯冲速度逐波 +4%、异变 ×1.2；敌弹 65ms/格、异变 65/1.2；蓝蜂 115ms/格 慢于紫 104 / 红 96 / 旗舰 128',
      approx(core.getDiveSpeedMs({ mode: 'classic', wave: 1 }, 'blue'), 115, 0.001)
        && approx(core.getDiveSpeedMs({ mode: 'classic', wave: 2 }, 'blue'), 115 / 1.04, 0.001)
        && approx(core.getDiveSpeedMs({ mode: 'mutant', wave: 1 }, 'blue'), 115 / 1.2, 0.001)
        && approx(core.getEnemyBulletMs({ mode: 'classic', wave: 1 }), 65, 0.001)
        && approx(core.getEnemyBulletMs({ mode: 'mutant', wave: 1 }), 65 / 1.2, 0.001)
        && core.getDiveSpeedMs({ mode: 'classic', wave: 1 }, 'blue') > core.getDiveSpeedMs({ mode: 'classic', wave: 1 }, 'purple')
        && core.getDiveSpeedMs({ mode: 'classic', wave: 1 }, 'purple') > core.getDiveSpeedMs({ mode: 'classic', wave: 1 }, 'red'));

    // 炮台移动、速度与边界
    const gm = core.createGame({ mode: 'classic', rng: core.createRng(3) });
    core.step(gm, 80, { right: true });
    const movedRight = approx(gm.player.x, 5.5, 0.001);
    core.step(gm, 2000, { right: true });
    const clampRight = gm.player.x === core.COLS - core.PLAYER_W;
    core.step(gm, 1500, { left: true });
    check('炮台只能左右移动：80ms 移 1 格、可长按连移，右边界 9 / 左边界 0，y 恒为 20',
      movedRight && clampRight && gm.player.x === 0 && gm.player.y === 20,
      j({ movedRight, clampRight, player: gm.player }));

    const gb = core.createGame({ mode: 'classic', rng: core.createRng(4) });
    core.step(gb, core.WAVE_IN_MS, {});
    gb.diveTimerMs = 99999;
    gb.convoyTimerMs = 99999;
    const b1 = core.firePlayer(gb);
    const b2 = core.firePlayer(gb);
    core.step(gb, 160, {});
    const b3 = core.firePlayer(gb);
    check('经典同屏 1 发：开火后冷却 160ms 内再按无效，冷却结束但旧弹仍在时仍不能发第二发',
      Boolean(b1) && b2 === null && b1.owner === 'player' && gb.bullets.filter((b) => b.owner === 'player').length === 1 && b3 === null,
      j({ b1: Boolean(b1), b2: Boolean(b2), b3: Boolean(b3) }));
    const gmu = core.createGame({ mode: 'mutant', rng: core.createRng(4) });
    core.step(gmu, core.WAVE_IN_MS_MUTANT, {});
    gmu.diveTimerMs = 99999;
    gmu.convoyTimerMs = 99999;
    const m1 = core.firePlayer(gmu);
    const m2 = core.firePlayer(gmu);
    core.step(gmu, 160, {});
    const m3 = core.firePlayer(gmu);
    const m4 = core.firePlayer(gmu);
    check('异变同屏 2 发：冷却结束可发第二发，第三发超上限无效',
      Boolean(m1) && m2 === null && Boolean(m3) && m4 === null
        && gmu.bullets.filter((b) => b.owner === 'player').length === 2,
      j({ m1: Boolean(m1), m2: Boolean(m2), m3: Boolean(m3), m4: Boolean(m4), count: gmu.bullets.length }));

    const gv = core.createGame({ mode: 'classic', rng: core.createRng(5) });
    core.step(gv, core.WAVE_IN_MS, {});
    gv.diveTimerMs = 99999;
    gv.convoyTimerMs = 99999;
    const pb = core.firePlayer(gv);
    const y0 = pb.y;
    core.step(gv, 16, {});
    const pbProbe = gv.bullets.find((b) => b.owner === 'player');
    const yAfter = pbProbe ? pbProbe.y : NaN;
    const enemyBullet = core.fireEnemyBullet(gv, gv.enemies.find((e) => e.type === 'blue'));
    const ey0 = enemyBullet.y;
    core.step(gv, 16, {});
    const ebAfter = gv.bullets.find((b) => b.owner === 'enemy');
    check('子弹速度：玩家弹 30ms/格向上、敌弹 65ms/格向下',
      approx(y0 - yAfter, 16 / 30, 0.002)
        && enemyBullet && ebAfter && approx(ebAfter.y - ey0, 16 / 65, 0.002),
      j({ y0, yAfter, ey0, ebAfter: ebAfter && ebAfter.y }));

    // 阵型横移与打空停顿
    const gf = core.createGame({ mode: 'classic', rng: core.createRng(6) });
    core.step(gf, core.WAVE_IN_MS, {});
    gf.diveTimerMs = 99999;
    gf.convoyTimerMs = 99999;
    core.step(gf, 520, {});
    const swing1 = gf.formationOffset === 2 && gf.formationDir === 1;
    core.step(gf, 520, {});
    const swing2 = gf.formationOffset === 1 && gf.formationDir === -1;
    check('编队横移：每 520ms 移 1 格，到边界（offset 2）折返，编队实体同步新列',
      swing1 && swing2 && gf.enemies.find((e) => e.type === 'flagship').x === gf.formationOffset + 4,
      j({ offset: gf.formationOffset, dir: gf.formationDir }));
    const formStepHalf = core.getFormationStepMs({ mode: 'classic', waveTotal: 40, enemies: new Array(20).fill({ phase: 'formation' }) });
    const formStepQuarter = core.getFormationStepMs({ mode: 'classic', waveTotal: 40, enemies: new Array(30).fill({ phase: 'formation' }) });
    const formStepEmpty = core.getFormationStepMs({ mode: 'classic', waveTotal: 46, enemies: [] });
    check('编队剩余越少横移越快：满编 520ms、少 1/4 约提速 10%（468ms）、少一半约 20%、清空触底 340ms',
      core.getFormationStepMs(gf) === 520 && approx(formStepQuarter, 520 * 0.9, 0.5)
        && approx(formStepHalf, 416, 0.5) && formStepEmpty === 340,
      j({ full: core.getFormationStepMs(gf), quarter: formStepQuarter, half: formStepHalf, empty: formStepEmpty }));

    const gp = core.createGame({ mode: 'classic', rng: core.createRng(6) });
    core.step(gp, core.WAVE_IN_MS, {});
    gp.diveTimerMs = 99999;
    gp.convoyTimerMs = 99999;
    gp.bullets = [{ owner: 'player', x: 0.1, y: -0.3, w: core.PLAYER_BULLET_W, h: core.PLAYER_BULLET_H, speedMs: 30, hit: false }];
    gp.formationStepMs = 16;
    core.drainEvents(gp);
    core.step(gp, 16, {});
    const pauseEvents = core.drainEvents(gp);
    const pauseSet = gp.formationPauseMs === 120 && pauseEvents.some((e) => e.type === 'playerMiss');
    const offsetBefore = gp.formationOffset;
    core.step(gp, 16, {});
    check('玩家子弹打空飞出顶部：编队停顿 120ms（期间不横移），产出 playerMiss',
      pauseSet && gp.formationPauseMs === 104 && gp.formationOffset === offsetBefore && pauseEvents.length >= 1,
      j({ pauseSet, pause: gp.formationPauseMs, offsetBefore, offset: gp.formationOffset }));

    // 击落计分
    function freshWave(mode = 'classic') {
      const state = core.createGame({ mode, rng: core.createRng(11) });
      core.step(state, core.getWaveInMs(state), {});
      state.diveTimerMs = 99999;
      state.convoyTimerMs = 99999;
      core.drainEvents(state);
      return state;
    }
    const gs = freshWave('classic');
    const blueF = gs.enemies.find((e) => e.type === 'blue' && e.phase === 'formation');
    const blueD = gs.enemies.find((e) => e.type === 'blue' && e.id !== blueF.id);
    const purpleF = gs.enemies.find((e) => e.type === 'purple' && e.phase === 'formation');
    const purpleD = gs.enemies.find((e) => e.type === 'purple' && e.id !== purpleF.id);
    const redF = gs.enemies.find((e) => e.type === 'red' && e.col === 6) || gs.enemies.find((e) => e.type === 'red');
    const redD = gs.enemies.find((e) => e.type === 'red' && e.id !== redF.id);
    const flagF = gs.enemies.find((e) => e.type === 'flagship');
    const scored = [];
    scored.push(core.killEnemy(gs, blueF, { inFlight: false }));
    scored.push(core.killEnemy(gs, blueD, { inFlight: true }));
    scored.push(core.killEnemy(gs, purpleF, { inFlight: false }));
    scored.push(core.killEnemy(gs, purpleD, { inFlight: true }));
    scored.push(core.killEnemy(gs, redF, { inFlight: false }));
    scored.push(core.killEnemy(gs, redD, { inFlight: true }));
    scored.push(core.killEnemy(gs, flagF, { inFlight: false }));
    check('原版计分：蓝 30/60、紫 40/80、红 50/100、编队内旗舰 60；击毁编队旗舰不触发停火奖励',
      j(scored) === j([30, 60, 40, 80, 50, 100, 60]) && gs.score === 420 && gs.flagshipRewardMs === 0 && gs.destroyed === 7,
      j({ scored, score: gs.score, reward: gs.flagshipRewardMs }));
    const gsm = freshWave('mutant');
    const mBlue = gsm.enemies.find((e) => e.type === 'blue');
    const mBlueD = gsm.enemies.find((e) => e.type === 'blue' && e.id !== mBlue.id);
    const mFlag = gsm.enemies.find((e) => e.type === 'flagship');
    const mscores = [
      core.killEnemy(gsm, mBlue, { inFlight: false }),
      core.killEnemy(gsm, mBlueD, { inFlight: true }),
      core.killEnemy(gsm, mFlag, { inFlight: false })
    ];
    check('异变得分全部 ×1.5：蓝 45/90、编队旗舰 90',
      j(mscores) === j([45, 90, 90]) && gsm.score === 225, j(mscores));

    // 旗舰飞行计分 150 / 200 / 300 / 800
    function flagshipCase(escortTotal, escortsAlive) {
      const st = freshWave('classic');
      const flag = st.enemies.find((e) => e.type === 'flagship');
      const escorts = st.enemies.filter((e) => e.type === 'red' && e.col >= 2 && e.col <= 4).slice(0, escortTotal);
      flag.phase = 'dive';
      flag.stage = 'descend';
      flag.x = 6;
      flag.y = 10;
      flag.escortTotal = escortTotal;
      flag.escortIds = escorts.map((e) => e.id);
      for (let i = escortsAlive; i < escorts.length; i += 1) {
        st.enemies.splice(st.enemies.indexOf(escorts[i]), 1);
      }
      const before = st.score;
      const gained = core.killEnemy(st, flag, { inFlight: true });
      return { gained, delta: st.score - before, reward: st.flagshipRewardMs };
    }
    const fSolo = flagshipCase(0, 0);
    const fOne = flagshipCase(1, 1);
    const fTwo = flagshipCase(2, 2);
    const fZero = flagshipCase(2, 0);
    check('旗舰俯冲计分：单机 150、带 1 护航 200、带 2 护航 300、先清两护航再杀旗舰 800；击毁后设停火 1200ms',
      fSolo.gained === 150 && fOne.gained === 200 && fTwo.gained === 300 && fZero.gained === 800
        && fZero.delta === 800 && fZero.reward === core.FLAGSHIP_REWARD_MS,
      j({ solo: fSolo.gained, one: fOne.gained, two: fTwo.gained, both: fZero.gained, reward: fZero.reward }));
    check('getFlagshipDiveScore 纯函数表：0/1/2 护航与先清双护航',
      core.getFlagshipDiveScore(0, 0) === 150 && core.getFlagshipDiveScore(1, 1) === 200
        && core.getFlagshipDiveScore(2, 2) === 300 && core.getFlagshipDiveScore(2, 0) === 800 && core.getFlagshipDiveScore(2, 1) === 200);

    // 飞行旗舰击毁停火 1.2s
    const gr = freshWave('classic');
    gr.player.invulnMs = 999999;
    const rFlag = gr.enemies.find((e) => e.type === 'flagship');
    const rPurple = gr.enemies.find((e) => e.type === 'purple');
    core.launchDive(gr, rPurple);
    rPurple.fireMs = 10;
    rPurple.shotsLeft = 3;
    rFlag.phase = 'dive';
    rFlag.stage = 'descend';
    rFlag.x = 5;
    rFlag.y = 10;
    rFlag.escortTotal = 0;
    core.killEnemy(gr, rFlag, { inFlight: true });
    core.drainEvents(gr);
    gr.diveTimerMs = 1;
    gr.convoyTimerMs = 1;
    core.step(gr, 500, {});
    const rewardEvents = core.drainEvents(gr);
    const frozen = gr.flagshipRewardMs > 0 && gr.flagshipRewardMs <= 750
      && !rewardEvents.some((e) => e.type === 'enemyDive' || e.type === 'convoyDive' || e.type === 'enemyFire');
    core.step(gr, 800, {});
    check('击毁飞行中旗舰：全场停火 1.2s、期间不发起新俯冲；1.2s 后计时归零',
      frozen && gr.flagshipRewardMs === 0,
      j({ frozen, reward: gr.flagshipRewardMs, rewardEvents: rewardEvents.map((e) => e.type) }));

    // 旗舰捕获红护卫 + 护航俯冲
    const gc = freshWave('classic');
    const cFlag = gc.enemies.find((e) => e.type === 'flagship' && e.col === 4);
    const zoneReds = gc.enemies.filter((e) => e.type === 'red' && e.col >= 2 && e.col <= 4);
    const otherReds = gc.enemies.filter((e) => e.type === 'red' && e.col >= 5 && e.col <= 7);
    const capturedOk = zoneReds.every((r) => core.isCaptured(gc, r)) && otherReds.every((r) => core.isCaptured(gc, r))
      && zoneReds.every((r) => core.findOwnerFlagship(gc, r).id === cFlag.id);
    // 第 1 波经典上限 2：旗舰只能带 1 架护卫（旗舰 + 1 = 2，同屏俯冲不超上限）
    const gc1 = freshWave('classic');
    gc1.convoyTimerMs = 16;
    core.drainEvents(gc1);
    core.step(gc1, 16, {});
    const gc1Ev = core.drainEvents(gc1).find((e) => e.type === 'convoyDive');
    const gc1Divers = core.countActiveDivers(gc1);
    check('第 1 波经典同屏上限 2：护航编队为旗舰 + 1 架红护卫，俯冲数 2 不超上限',
      gc1Ev && gc1Ev.escorts === 1 && gc1Divers === 2 && gc1Divers === core.getDiveCap(gc1),
      j({ convoy: gc1Ev, divers: gc1Divers, cap: core.getDiveCap(gc1) }));
    // 第 2 波起上限 3：旗舰可带满 2 架护卫
    cFlag.escortTotal = 0;
    gc.wave = 2;
    gc.convoyTimerMs = 16;
    core.drainEvents(gc);
    core.step(gc, 16, {});
    const convoyEvents = core.drainEvents(gc);
    const convoyEv = convoyEvents.find((e) => e.type === 'convoyDive');
    const escorts = gc.enemies.filter((e) => e.escortOf === cFlag.id);
    const thirdRed = zoneReds.find((r) => !escorts.includes(r));
    const convoyProbe = gc.enemies.find((e) => e.id === cFlag.id);
    check('旗舰捕获下方 3 列红护卫：第 2 波起带队携带最多 2 架、同区域第 3 架留队；护航只在本旗舰区域抽取，同屏 3 只不超上限',
      capturedOk && convoyEv && convoyEv.escorts === 2 && escorts.length === 2
        && escorts.every((e) => e.phase === 'dive' && e.col >= 2 && e.col <= 4 && e.convoyLeader === cFlag.id)
        && convoyProbe.phase === 'dive' && convoyProbe.escortTotal === 2 && convoyProbe.escortIds.length === 2
        && thirdRed.phase === 'formation' && core.isCaptured(gc, thirdRed)
        && core.countActiveDivers(gc) === core.getDiveCap(gc),
      j({ capturedOk, convoyEv, escorts: escorts.map((e) => [e.col, e.phase, e.convoyLeader]), third: thirdRed && thirdRed.phase, cap: core.getDiveCap(gc) }));
    gc.enemies.splice(gc.enemies.indexOf(convoyProbe), 1);
    check('旗舰阵亡后，被捕获的红护卫解锁可单独俯冲',
      !core.isCaptured(gc, thirdRed) && core.findOwnerFlagship(gc, thirdRed) === null);

    // 外侧列脱队
    const gd = freshWave('classic');
    gd.player.invulnMs = 999999;
    gd.convoyTimerMs = 99999;
    gd.diveTimerMs = 10;
    let maxDivers = 0;
    let soloDives = 0;
    let soloOuterOk = true;
    for (let i = 0; i < 70; i += 1) {
      const beforePhases = new Map(gd.enemies.map((e) => [e.id, e.phase]));
      core.step(gd, 100, {});
      const divers = core.countActiveDivers(gd);
      maxDivers = Math.max(maxDivers, divers);
      for (const e of gd.enemies) {
        const prev = beforePhases.get(e.id);
        if (prev === 'formation' && e.phase === 'dive' && e.type !== 'flagship' && !e.convoyLeader) {
          soloDives += 1;
          if (e.col !== 0 && e.col !== 9) soloOuterOk = false;
        }
      }
    }
    check('普通俯冲只从编队最外侧存活列脱队；第 1 波同屏俯冲不超过上限 2',
      soloDives > 0 && soloOuterOk && maxDivers <= core.getDiveCap(gd) && maxDivers >= 1,
      j({ soloDives, soloOuterOk, maxDivers, cap: core.getDiveCap(gd) }));
    const noCapturedCand = (() => {
      const st = freshWave('classic');
      for (let i = 0; i < 80; i += 1) {
        const cand = core.findOuterDiveCandidate(st);
        if (!cand) return false;
        if (cand.type === 'red' && core.isCaptured(st, cand)) return false;
      }
      return true;
    })();
    check('旗舰存活时，被捕获的红护卫不会成为普通俯冲候选', noCapturedCand);

    // 俯冲三段路径 + 飞过炮台上方线停火
    const gpath = freshWave('classic');
    gpath.player.invulnMs = 999999;
    const pathBlue = gpath.enemies.find((e) => e.type === 'blue' && e.col === 0 && e.row === 3);
    core.launchDive(gpath, pathBlue);
    const stages = new Set();
    let returned = false;
    for (let i = 0; i < 1200; i += 1) {
      core.step(gpath, 16, {});
      stages.add(pathBlue.stage);
      if (pathBlue.phase === 'formation') { returned = true; break; }
    }
    check('俯冲路径三段：descend → ascend → return，飞出顶部后归位编队（阶段事件齐全）',
      returned && stages.has('descend') && stages.has('ascend') && stages.has('return')
        && approx(pathBlue.x, gpath.formationOffset + pathBlue.col, 0.001) && pathBlue.y === core.FORMATION_TOP + pathBlue.row,
      j({ returned, stages: [...stages], pos: [pathBlue.x, pathBlue.y, pathBlue.phase, pathBlue.stage] }));
    const gfire = freshWave('classic');
    gfire.player.invulnMs = 999999;
    const fireBlue = gfire.enemies.find((e) => e.type === 'blue');
    core.launchDive(gfire, fireBlue);
    fireBlue.y = core.ROWS - 4 + 0.3;
    fireBlue.x = 1;
    fireBlue.fireMs = 1;
    fireBlue.shotsLeft = 3;
    core.drainEvents(gfire);
    core.step(gfire, 16, {});
    const firedBelowLine = core.drainEvents(gfire).some((e) => e.type === 'enemyFire' && e.from === 'blue' && e.y > core.ROWS - 4);
    check('俯冲敌机飞过炮台上方两行线（y≥ROWS-4）后不再开火', !firedBelowLine && gfire.bullets.every((b) => b.owner !== 'enemy'));
    const gfire2 = freshWave('classic');
    gfire2.player.invulnMs = 999999;
    gfire2.diveTimerMs = 99999;
    gfire2.convoyTimerMs = 99999;
    const firePurple = gfire2.enemies.find((e) => e.type === 'purple' && e.col === 1);
    core.launchDive(gfire2, firePurple);
    firePurple.x = 1;
    firePurple.y = 5;
    firePurple.fireMs = 10;
    firePurple.shotsLeft = 3;
    core.drainEvents(gfire2);
    core.step(gfire2, 300, {});
    const purpleShots = core.drainEvents(gfire2).filter((e) => e.type === 'enemyFire' && e.from === 'purple').length;
    check('俯冲中的紫使者会开火（每次俯冲最多 3 发）', purpleShots >= 1 && purpleShots <= 3, j({ purpleShots }));

    // 玩家受击 / 无敌 / 掉命回编队
    const gh = freshWave('classic');
    gh.enemies = gh.enemies.filter((e) => e.type === 'blue').slice(0, 3);
    core.step(gh, 16, {});
    const swarmBefore = gh.swarm === true && gh.enemies.every((e) => e.phase === 'swarm');
    gh.player.invulnMs = 0;
    gh.bullets = [{ owner: 'enemy', x: gh.player.x + 1.2, y: gh.player.y + 0.4, w: core.ENEMY_BULLET_W, h: core.ENEMY_BULLET_H, speedMs: 65, from: 'blue' }];
    core.drainEvents(gh);
    core.step(gh, 16, {});
    const hitEvents = core.drainEvents(gh);
    check('玩家受击：掉 1 命、清全屏敌弹、俯冲敌机回编队、重置狂暴判定、获得 1500ms 无敌并产出 respawn',
      swarmBefore && gh.lives === 2 && gh.player.invulnMs === core.RESPAWN_INVULN_MS
        && gh.bullets.length === 0 && gh.swarm === false
        && gh.enemies.every((e) => e.phase === 'formation')
        && hitEvents.some((e) => e.type === 'playerHit') && hitEvents.some((e) => e.type === 'respawn'),
      j({ swarmBefore, lives: gh.lives, invuln: gh.player.invulnMs, swarm: gh.swarm, events: hitEvents.map((e) => e.type) }));
    const livesBefore = gh.lives;
    gh.bullets = [{ owner: 'enemy', x: gh.player.x + 1.2, y: gh.player.y + 0.4, w: core.ENEMY_BULLET_W, h: core.ENEMY_BULLET_H, speedMs: 65, from: 'blue' }];
    core.step(gh, 16, {});
    check('1500ms 无敌期内再被敌弹命中不扣命', gh.lives === livesBefore, j({ before: livesBefore, after: gh.lives }));
    // 上一步无敌期校验已消耗 16ms，此时冷静期剩 768ms
    core.step(gh, 752, {});
    const swarmStillPaused = gh.swarm === false;
    core.step(gh, 16, {});
    const swarmPauseEnded = gh.swarm === false;
    core.step(gh, 16, {});
    check('掉命后重新判定狂暴蜂群：800ms 冷静期后才再次进入狂暴', swarmStillPaused && swarmPauseEnded && gh.swarm === true, j({ swarmStillPaused, swarmPauseEnded, swarm: gh.swarm }));

    // 命尽
    const go = freshWave('classic');
    go.lives = 1;
    go.player.invulnMs = 0;
    go.bullets = [{ owner: 'enemy', x: go.player.x + 1.2, y: go.player.y + 0.4, w: core.ENEMY_BULLET_W, h: core.ENEMY_BULLET_H, speedMs: 65, from: 'blue' }];
    core.drainEvents(go);
    core.step(go, 16, {});
    check('生命耗尽：lives=0、status=over、phase=over，产出 gameOver 事件',
      go.lives === 0 && go.status === 'over' && go.phase === 'over'
        && core.drainEvents(go).some((e) => e.type === 'gameOver'));

    // 7000 分奖命
    const ge = core.createGame({ mode: 'classic', rng: core.createRng(8) });
    ge.score = 6990;
    const gained = core.awardScore(ge, 10);
    const extraEvents = core.drainEvents(ge);
    const extraFirst = ge.score === 7000 && ge.lives === 4 && ge.extraLifeAwarded === true
      && extraEvents.some((e) => e.type === 'extraLife') && gained === 10;
    const ge2 = core.createGame({ mode: 'classic', rng: core.createRng(8) });
    ge2.lives = core.MAX_LIVES;
    ge2.score = 6990;
    core.awardScore(ge2, 10);
    const extraCap = ge2.lives === core.MAX_LIVES && ge2.extraLifeAwarded === true;
    ge2.score = 9000;
    core.awardScore(ge2, 10);
    check('累计 7000 分奖励 1 条命（上限 5，整局只奖一次，上限时仍标记已领取）',
      extraFirst && extraCap && ge2.lives === core.MAX_LIVES && core.MAX_LIVES === 5,
      j({ extraFirst, extraCap, lives: ge2.lives }));

    // 狂暴蜂群
    const gw = freshWave('classic');
    gw.player.invulnMs = 999999;
    gw.enemies = gw.enemies.filter((e) => e.type === 'blue').slice(0, 3);
    gw.enemies.forEach((e) => { e.phase = 'formation'; });
    core.drainEvents(gw);
    core.step(gw, 16, {});
    const swarmOn = gw.swarm === true && gw.enemies.every((e) => e.phase === 'swarm')
      && core.drainEvents(gw).some((e) => e.type === 'swarmStart');
    core.step(gw, 6000, {});
    const stillSwarm = gw.enemies.length === 3 && gw.enemies.every((e) => e.phase === 'swarm');
    check('编队剩余 ≤3 只触发狂暴蜂群：全部连续俯冲不归位（6 秒后仍是 swarm）', swarmOn && stillSwarm, j({ swarmOn, stillSwarm }));
    const gb2 = freshWave('classic');
    gb2.enemies = gb2.enemies.filter((e) => e.type === 'red' || e.type === 'flagship');
    gb2.enemies.slice(1).forEach((e) => { e.phase = 'formation'; });
    check('蓝蜂 + 紫使者归零（只剩红护卫 / 旗舰）同样触发狂暴蜂群判定', core.isSwarmCondition(gb2));
    const gnormal = freshWave('classic');
    check('满编队 46 只 / 蓝紫尚存时不会误触发狂暴', core.isSwarmCondition(gnormal) === false);

    // 清波 -> 下一波 -> 旗舰逃跑继承与上限
    const gnext = freshWave('classic');
    gnext.enemies = gnext.enemies.filter((e) => e.type === 'blue').slice(0, 3);
    core.step(gnext, 16, {});
    gnext.enemies.slice().forEach((e) => core.killEnemy(gnext, e, {}));
    core.step(gnext, 16, {});
    const waveClearOK = gnext.phase === 'waveClear' && core.drainEvents(gnext).some((e) => e.type === 'waveClear');
    core.step(gnext, core.WAVE_CLEAR_MS, {});
    check('清空一波 → waveClear 1200ms → 自动进入下一波（WAVE 2、重新排 46 只编队、无终点循环）',
      waveClearOK && gnext.wave === 2 && gnext.phase === 'waveIn' && gnext.enemies.length === 46
        && core.drainEvents(gnext).some((e) => e.type === 'waveStart' && e.wave === 2 && e.flagships === 2),
      j({ waveClearOK, wave: gnext.wave, phase: gnext.phase, enemies: gnext.enemies.length }));

    const gesc = freshWave('classic');
    gesc.enemies = gesc.enemies.filter((e) => !(e.type === 'red' && e.col >= 2 && e.col <= 4));
    core.drainEvents(gesc);
    core.step(gesc, 16, {});
    const escEv = core.drainEvents(gesc);
    const escFlag = gesc.enemies.find((e) => e.type === 'flagship' && e.col === 4);
    const escapeStarted = Boolean(escFlag) && escFlag.phase === 'escape' && escEv.some((e) => e.type === 'flagshipEscape');
    core.step(gesc, 500, {});
    const escaped = gesc.escapedThisWave === 1 && !gesc.enemies.some((e) => e.id === escFlag.id);
    gesc.enemies.splice(0);
    core.step(gesc, 16, {});
    core.step(gesc, core.WAVE_CLEAR_MS, {});
    const flagsWave2 = gesc.enemies.filter((e) => e.type === 'flagship').length;
    check('旗舰 3 架护卫全灭后逃跑（本波不返、不计入剩余）；下一波旗舰数 = 2 + 上波逃走数 = 3',
      escapeStarted && escaped && gesc.wave === 2 && flagsWave2 === 3 && gesc.enemies.length === 47,
      j({ escapeStarted, escaped, wave: gesc.wave, flagsWave2, total: gesc.enemies.length }));

    const gesc0 = freshWave('classic');
    core.step(gesc0, 16, {});
    const noPrematureEscape = !core.drainEvents(gesc0).some((e) => e.type === 'flagshipEscape');
    check('护卫未清完的旗舰不会提前逃跑', noPrematureEscape);

    const gcap = freshWave('classic');
    gcap.escapedThisWave = 5;
    gcap.enemies.splice(0);
    core.step(gcap, 16, {});
    core.step(gcap, core.WAVE_CLEAR_MS, {});
    const capFlags = gcap.enemies.filter((e) => e.type === 'flagship').length;
    check('连续逃跑累计到下一波时旗舰数封顶 4 架（46 → 48 只）', capFlags === 4 && gcap.enemies.length === 48, j({ capFlags, total: gcap.enemies.length }));

    // 玩家子弹命中判定
    const gcol = freshWave('classic');
    const targetBlue = gcol.enemies.find((e) => e.type === 'blue');
    gcol.bullets = [{ owner: 'player', x: targetBlue.x + 0.35, y: targetBlue.y + 0.5, w: core.PLAYER_BULLET_W, h: core.PLAYER_BULLET_H, speedMs: 30, hit: false }];
    core.drainEvents(gcol);
    core.step(gcol, 16, {});
    const colEvents = core.drainEvents(gcol);
    check('玩家子弹命中编队蓝蜂：击毁 +30 分、剩余 45、产出 enemyKilled（inFlight=false）',
      !gcol.enemies.includes(targetBlue) && gcol.score === 30 && gcol.enemies.length === 45
        && colEvents.some((e) => e.type === 'enemyKilled' && e.enemyType === 'blue' && e.score === 30 && e.inFlight === false),
      j({ score: gcol.score, enemies: gcol.enemies.length, events: colEvents.map((e) => e.type) }));
  }

  /* ======================================================================
     二、真机页面
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('', 550);
  await js(`localStorage.clear(); true`);
  await t.goto('game/galaxian', 650);
  await waitFor(`Boolean(window.__galaxianDebug)`, 9000, 100);
  await sleep(250);

  check('页面注册：模块 id=galaxian / title 小蜜蜂，调试钩子就绪，初始待机经典模式',
    gxUi.id === 'galaxian' && gxUi.title === '小蜜蜂'
      && await js(`document.querySelector('.brick-shell__brand')?.textContent.replace(/\\s+/g,' ').trim()`) === '14 · GALAXIAN'
      && await js(`(() => { const s = window.__galaxianDebug.snapshot(); return s.ui === 'idle' && s.mode === 'classic' && s.overlayView === 'idle'; })()`));

  check('存档键：mod-galaxian-best / mod-galaxian-best-mutant / mod-galaxian-mode-v1 / mod-galaxian-sound-v1',
    gxUi.STORAGE_KEYS.BEST_KEY === 'mod-galaxian-best' && gxUi.STORAGE_KEYS.MUTANT_BEST_KEY === 'mod-galaxian-best-mutant'
      && gxUi.STORAGE_KEYS.MODE_KEY === 'mod-galaxian-mode-v1' && gxUi.STORAGE_KEYS.SOUND_KEY === 'mod-galaxian-sound-v1');

  const shellInfo = await js(`(() => {
    const shell = document.querySelector('.mod-galaxian-root .brick-shell');
    const buttons = [...document.querySelectorAll('.mod-galaxian-root .brick-key')];
    const reset = buttons.some((b) => /reset/i.test(b.textContent) || /reset/i.test(b.getAttribute('aria-label') || ''));
    const fire = document.querySelector('#mod-gx-fire').getBoundingClientRect();
    const up = document.querySelector('[data-gx-dir="up"]');
    const status = document.querySelector('#mod-gx-status');
    const hud = document.querySelector('#mod-gx-hud');
    return {
      theme: shell.dataset.brickTheme, brickMode: shell.dataset.brickMode,
      count: buttons.length, reset, fireW: fire.width, fireH: fire.height,
      upDisabled: up.disabled, downDisabled: document.querySelector('[data-gx-dir="down"]').disabled,
      hasHud: Boolean(hud), hasStatus: Boolean(status),
      screenCount: document.querySelectorAll('.mod-galaxian-root .brick-shell__screen').length,
      canvasWrap: Boolean(document.querySelector('#mod-gx-field')),
      rightPanel: Boolean(document.querySelector('.mt-panel')),
      idleText: window.__galaxianDebug.getOverlayText()
    };
  })()`);
  check('砖块机外壳：14 · GALAXIAN 铭牌、经典主题 galaxian-classic、8 枚实体键（十字 4 + 功能 3 + FIRE），无 RESET',
    shellInfo.theme === 'galaxian-classic' && shellInfo.brickMode === 'classic' && shellInfo.count === 8 && shellInfo.reset === false,
    j(shellInfo));
  check('方案 A 全宽 LCD：单屏 .brick-shell__screen，无右侧状态栏；顶部 HUD + 底部状态条 + 整块战场就位',
    shellInfo.screenCount === 1 && shellInfo.rightPanel === false && shellInfo.hasHud && shellInfo.hasStatus && shellInfo.canvasWrap, j(shellInfo));
  check('FIRE 大圆键直径 ≥ 60px；↑↓ 仅保留外观不绑动作（初始 disabled）',
    shellInfo.fireW >= 60 && shellInfo.fireH >= 60 && shellInfo.upDisabled === true && shellInfo.downDisabled === true, j(shellInfo));
  check('待机弹层：标题 小蜜蜂 / 双模式分段 经典蜂群 & 霓虹蜂群 / 最高分 / 规则 / 开始游戏；不含坦克大战守基地文案',
    shellInfo.idleText.includes('小蜜蜂') && shellInfo.idleText.includes('经典蜂群') && shellInfo.idleText.includes('霓虹蜂群')
      && shellInfo.idleText.includes('最高分 000000') && shellInfo.idleText.includes('开始游戏')
      && shellInfo.idleText.includes('800') && !shellInfo.idleText.includes('守基地'), shellInfo.idleText);

  const idleLayout = await js(`(() => {
    const root = document.querySelector('.mod-galaxian-root').getBoundingClientRect();
    const lcd = document.querySelector('.gx-lcd').getBoundingClientRect();
    const btn = document.querySelector('#mod-gx-start').getBoundingClientRect();
    const overlay = document.querySelector('#mod-gx-overlay').getBoundingClientRect();
    return { scrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight,
      rootBottom: root.bottom, lcdBottom: lcd.bottom, lcdW: lcd.width, lcdH: lcd.height,
      btnInOverlay: btn.top >= overlay.top && btn.bottom <= overlay.bottom, btnH: btn.height,
      modePressed: [...document.querySelectorAll('.gx-mode-button')].map((b) => [b.dataset.mode, b.getAttribute('aria-pressed')]) };
  })()`);
  check('390×844 待机一屏：无横向溢出、外壳与 LCD 不超出视口、开始按钮在 LCD 弹层内完整可见',
    idleLayout.scrollW <= idleLayout.innerW + 1 && idleLayout.rootBottom <= idleLayout.innerH + 1
      && idleLayout.lcdBottom <= idleLayout.innerH + 1 && idleLayout.btnInOverlay && idleLayout.btnH >= 44,
    j(idleLayout));
  await t.shot('01-idle-390.png');

  // SOUND 键
  await js(`document.querySelector('#mod-gx-sound').click(); true`);
  const soundOff = await js(`(() => { const b = document.querySelector('#mod-gx-sound'); return { pressed: b.getAttribute('aria-pressed'), stored: localStorage.getItem('mod-galaxian-sound-v1') }; })()`);
  await js(`document.querySelector('#mod-gx-sound').click(); true`);
  const soundOn = await js(`document.querySelector('#mod-gx-sound').getAttribute('aria-pressed')`);
  check('SOUND 键可切换静音并写入 mod-galaxian-sound-v1（false / true），再按恢复开启',
    soundOff.pressed === 'false' && soundOff.stored === 'false' && soundOn === 'true', j({ soundOff, soundOn }));

  // 点实体 FIRE 开始
  await js(`document.querySelector('#mod-gx-fire').click(); true`);
  await sleep(350);
  const started = await js(`(() => {
    const d = window.__galaxianDebug; const s = d.snapshot();
    return { ui: s.ui, overlay: s.overlayView, wave: s.game.wave, lives: s.game.lives, enemies: s.game.enemies.length,
      scoreText: document.querySelector('#mod-gx-score').textContent, bestText: document.querySelector('#mod-gx-best').textContent,
      waveText: document.querySelector('#mod-gx-wave').textContent, leftText: document.querySelector('#mod-gx-left').textContent,
      hearts: document.querySelector('#mod-gx-lives').textContent.trim(), badge: document.querySelector('#mod-gx-badge').textContent,
      status: document.querySelector('#mod-gx-status-text').textContent,
      upDisabled: document.querySelector('[data-gx-dir="up"]').disabled,
      leftDisabled: document.querySelector('[data-gx-dir="left"]').disabled,
      rightDisabled: document.querySelector('[data-gx-dir="right"]').disabled,
      overlayHidden: document.querySelector('#mod-gx-overlay').hidden,
      screenVis: getComputedStyle(document.querySelector('.gx-field')).visibility,
      view: d.view(),
      field: (() => { const f = document.querySelector('#mod-gx-field').getBoundingClientRect(); const c = document.querySelector('#mod-gx-canvas').getBoundingClientRect(); return { fw: f.width, fh: f.height, left: c.left - f.left, right: f.right - c.right, top: c.top - f.top, bottom: f.bottom - c.bottom, cw: c.width, ch: c.height }; })()
    };
  })()`);
  check('点实体 FIRE 开始：ui=running、弹层隐藏、WAVE 1、3 条命、46 只敌机、HUD 全就位',
    started.ui === 'running' && started.overlay === 'none' && started.overlayHidden === true && started.screenVis === 'visible'
      && started.wave === 1 && started.lives === 3 && started.enemies === 46
      && started.scoreText === '000000' && started.bestText === '000000' && started.waveText === '1' && started.leftText === '46'
      && started.hearts === '♥♥♥' && started.badge === '经典蜂群' && started.status.includes('WAVE 1') && started.status.includes('剩余 46') && started.status.includes('俯冲 0/2'),
    j(started));
  check('运行中只启用 ← → 与 FIRE：↑↓ 保持 disabled，左右键可用',
    started.upDisabled === true && started.leftDisabled === false && started.rightDisabled === false);
  check('390 竖屏：12:22 整格战场 192×352（每格 16px）居中于全宽 LCD 战场区，可玩区铺满画布、无内部留白死区',
    started.view.W === 192 && started.view.H === 352 && started.view.cell === 16
      && started.view.pfW === started.view.W && started.view.pfH === started.view.H
      && started.view.pfX === 0 && started.view.pfY === 0 && started.view.W / started.view.H === 12 / 22
      && started.field.cw === 192 && started.field.ch === 352
      && Math.abs(started.field.left - started.field.right) <= 1.5 && started.field.left >= 0
      && Math.abs(started.field.top - started.field.bottom) <= 1.5 && started.field.top >= 0,
    j({ view: started.view, field: started.field }));
  check('390 竖屏 LCD 两侧余量显示点阵玻璃底纹（画布不拉宽、无斜纹死区），HUD 仍为两行 + 底部状态条显示',
    started.field.fw > started.field.cw && started.field.fh >= started.field.ch
      && await js(`(() => { const hud=document.querySelector('.gx-hud'); const status=document.querySelector('#mod-gx-status'); return getComputedStyle(hud).flexDirection === 'column' && getComputedStyle(status).display !== 'none'; })()`));

  await sleep(1100);
  await t.shot('02-classic-play-390.png');

  // 经典单色点阵（低饱和）
  const classicSat = await js(`(() => {
    const c = document.querySelector('#mod-gx-canvas'); const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let sat = 0, total = 0, sum = 0, dark = 0;
    for (let i = 0; i < d.length; i += 16) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 60) sat += 1;
      const avg = (r + g + b) / 3; sum += avg;
      if (avg < 70) dark += 1;
      total += 1;
    }
    return { sat, total, avg: sum / total, dark };
  })()`);
  check('经典模式保持单色点阵 LCD（高饱和像素为 0、浅灰绿底、大量深墨色蜂群像素）',
    classicSat.sat === 0 && classicSat.avg > 100 && classicSat.dark > 15 && classicSat.total > 20000, j(classicSat));

  // 冻结后用调试步进做确定性输入测试
  await js(`window.__galaxianDebug.freeze(); const g = window.__galaxianDebug.game(); g.bullets = []; g.player.fireCooldownMs = 0; true`);
  await js(`window.__galaxianDebug.step(16, { fire: true }); true`);
  await js(`window.__galaxianDebug.step(160, { fire: true }); true`);
  const classicHold = await js(`(() => { const g = window.__galaxianDebug.game(); return { playerBullets: g.bullets.filter((b) => b.owner === 'player').length, y: g.bullets.filter((b) => b.owner === 'player')[0]?.y }; })()`);
  check('经典模式按住 FIRE 自动连发但受同屏 1 发上限限制（160ms 后仍只有 1 发）',
    classicHold.playerBullets === 1, j(classicHold));

  await js(`window.__galaxianDebug.unfreeze(); true`);
  // 键盘 ← / → / A D 移动
  const xb = await js(`window.__galaxianDebug.game().player.x`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', bubbles: true })); true`);
  await sleep(250);
  await js(`document.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft', bubbles: true })); true`);
  const xa = await js(`window.__galaxianDebug.game().player.x`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true })); true`);
  await sleep(250);
  await js(`document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true })); true`);
  const xc = await js(`window.__galaxianDebug.game().player.x`);
  check('键盘 ← / D 按住可持续移动炮台（左移后右移），y 保持不变',
    xa < xb && xc > xa && await js(`window.__galaxianDebug.game().player.y`) === 20, j({ xb, xa, xc }));

  // 实体 ← → 按住
  const leftBtn = await js(`(() => { const b = document.querySelector('[data-gx-dir="left"]'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()`);
  await js(`window.__galaxianDebug.freeze(); true`);
  await js(`(() => { const g = window.__galaxianDebug.game(); g.player.x = 4.5; return true; })()`);
  await js(`window.__galaxianDebug.unfreeze(); true`);
  await t.touch('touchStart', [{ x: leftBtn.x, y: leftBtn.y }]);
  await sleep(260);
  await t.touch('touchEnd', []);
  await sleep(60);
  const heldLeft = await js(`(() => { const g = window.__galaxianDebug.game(); return { x: g.player.x, pressed: document.querySelectorAll('.brick-key.is-pressed').length }; })()`);
  check('实体 ← 键可按住连移（x 减小、松手清掉按压态）', heldLeft.x < 4.5 && heldLeft.pressed === 0, j({ leftBtn, heldLeft }));

  // 画布：向右拖动移动 + 轻点开火
  const cpt = await js(`(() => { const c = document.querySelector('#mod-gx-canvas'); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.72 }; })()`);
  await js(`window.__galaxianDebug.freeze(); true`);
  await js(`(() => { const g = window.__galaxianDebug.game(); g.player.x = 2; g.bullets = []; g.player.fireCooldownMs = 0; return true; })()`);
  await js(`window.__galaxianDebug.unfreeze(); true`);
  const dragBefore = await js(`window.__galaxianDebug.game().player.x`);
  await t.touch('touchStart', [{ x: cpt.x, y: cpt.y }]);
  await sleep(40);
  for (let i = 1; i <= 4; i += 1) {
    await t.touch('touchMove', [{ x: cpt.x + i * 14, y: cpt.y }]);
    await sleep(70);
  }
  await t.touch('touchEnd', []);
  await sleep(60);
  const dragAfter = await js(`window.__galaxianDebug.game().player.x`);
  check('画布上左右拖动可移动炮台（右拖 x 增大）', dragAfter > dragBefore, j({ dragBefore, dragAfter }));
  await js(`(() => { const g = window.__galaxianDebug.game(); g.bullets = []; g.player.fireCooldownMs = 0; return true; })()`);
  await t.tapPoint(cpt.x, cpt.y - 100, 30);
  await sleep(80);
  const tapBullets = await js(`window.__galaxianDebug.game().bullets.filter((b) => b.owner === 'player').length`);
  check('画布轻点（不拖动）触发一次开火', tapBullets >= 1, j({ tapBullets }));

  // 暂停、冻结、确认链路
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true })); true`);
  await sleep(160);
  const paused = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return { ui: s.ui, overlay: s.overlayView, text: d.getOverlayText(),
    pausedDisabled: document.querySelector('#mod-gx-pause-button').disabled }; })()`);
  const frozenState = await js(`(() => { const s = window.__galaxianDebug.snapshot(); return [s.game.score, s.game.enemies.length, s.game.phaseMs, s.game.player.x].join('|'); })()`);
  await sleep(260);
  const frozenState2 = await js(`(() => { const s = window.__galaxianDebug.snapshot(); return [s.game.score, s.game.enemies.length, s.game.phaseMs, s.game.player.x].join('|'); })()`);
  check('P 键暂停：ui=paused、显示暂停层（暂停 / 继续游戏 / 重新开始 / 切到霓虹 / 待机）',
    paused.ui === 'paused' && paused.overlay === 'paused' && paused.text.includes('暂停') && paused.text.includes('继续游戏')
      && paused.text.includes('重新开始') && paused.text.includes('切到霓虹') && paused.text.includes('待机'), j(paused));
  check('暂停期间对局计时 / 分数 / 敌军数量 / 炮台位置完全冻结', frozenState === frozenState2, j({ frozenState, frozenState2 }));
  await t.shot('03-paused-390.png');
  await js(`window.__galaxianDebug.triggerAction('resume'); true`);
  await sleep(100);
  check('暂停层「继续游戏」恢复运行', await js(`window.__galaxianDebug.snapshot().ui`) === 'running');

  // 失焦自动暂停
  await js(`window.dispatchEvent(new Event('blur')); true`);
  await sleep(100);
  const blurPaused = await js(`window.__galaxianDebug.snapshot().ui`);
  await js(`window.__galaxianDebug.triggerAction('resume'); true`);
  check('窗口失焦自动暂停', blurPaused === 'paused');

  // 运行中点 ON/OFF：结束本局确认，可取消回到运行
  await js(`document.querySelector('#mod-gx-power').click(); true`);
  await sleep(100);
  const powerConfirm = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return { ui: s.ui, overlay: s.overlayView, confirmKind: s.confirmKind, text: d.getOverlayText() }; })()`);
  check('运行中点 ON/OFF：先暂停并弹出结束本局确认层（结束本局 / 取消）',
    powerConfirm.ui === 'paused' && powerConfirm.overlay === 'confirm' && powerConfirm.confirmKind === 'power'
      && powerConfirm.text.includes('结束本局？') && powerConfirm.text.includes('取消'), j(powerConfirm));
  await js(`window.__galaxianDebug.triggerAction('cancel-confirm'); true`);
  await sleep(100);
  check('结束本局确认取消后自动回到运行状态（未丢进度）', await js(`window.__galaxianDebug.snapshot().ui`) === 'running');
  await js(`document.querySelector('#mod-gx-power').click(); true`);
  await sleep(80);
  await js(`window.__galaxianDebug.triggerAction('power-confirm'); true`);
  await sleep(120);
  const backIdle = await js(`window.__galaxianDebug.snapshot()`);
  check('确认结束本局回到待机层', backIdle.ui === 'idle' && backIdle.overlayView === 'idle', j({ ui: backIdle.ui, overlay: backIdle.overlayView }));

  // 暂停 -> 重新开始确认 -> 取消留在暂停 -> 确认重开
  await js(`window.__galaxianDebug.start(); true`);
  await sleep(1000);
  await js(`window.__galaxianDebug.pause(); true`);
  await sleep(60);
  await js(`window.__galaxianDebug.triggerAction('restart'); true`);
  await sleep(80);
  const resetConfirm = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return { overlay: s.overlayView, confirmKind: s.confirmKind, text: d.getOverlayText() }; })()`);
  check('暂停层「重新开始」弹出重开确认层（当前对局进度将清空 / 取消 / 确认重开）',
    resetConfirm.overlay === 'confirm' && resetConfirm.confirmKind === 'reset'
      && resetConfirm.text.includes('重新开始？') && resetConfirm.text.includes('取消') && resetConfirm.text.includes('确认重开'), j(resetConfirm));
  await js(`window.__galaxianDebug.triggerAction('cancel-confirm'); true`);
  await sleep(80);
  const cancelReset = await js(`window.__galaxianDebug.snapshot().ui`);
  await js(`window.__galaxianDebug.triggerAction('resume'); true`);
  await sleep(60);
  await js(`window.__galaxianDebug.pause(); true`);
  await sleep(60);
  await js(`window.__galaxianDebug.triggerAction('restart'); true`);
  await sleep(60);
  await js(`window.__galaxianDebug.triggerAction('reset-confirm'); true`);
  await sleep(120);
  const restarted = await js(`window.__galaxianDebug.snapshot()`);
  check('重开确认取消回到暂停；确认后立即 running、分数 0、WAVE 1、3 条命、46 只',
    cancelReset === 'paused' && restarted.ui === 'running' && restarted.overlayView === 'none'
      && restarted.game.score === 0 && restarted.game.wave === 1 && restarted.game.lives === 3 && restarted.game.enemies.length === 46,
    j({ cancelReset, restarted: { ui: restarted.ui, score: restarted.game.score, wave: restarted.game.wave } }));

  // 暂停 -> 切换模式确认
  await js(`window.__galaxianDebug.pause(); true`);
  await sleep(60);
  await js(`window.__galaxianDebug.triggerAction('switch-mode'); true`);
  await sleep(80);
  const modeConfirm = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return { overlay: s.overlayView, confirmKind: s.confirmKind, pending: s.pendingMode, text: d.getOverlayText() }; })()`);
  check('暂停层「切到霓虹」弹出模式切换确认层（切换到霓虹？将结束当前对局回到标题页）',
    modeConfirm.overlay === 'confirm' && modeConfirm.confirmKind === 'mode' && modeConfirm.pending === 'mutant'
      && modeConfirm.text.includes('切换到霓虹？') && modeConfirm.text.includes('取消') && modeConfirm.text.includes('切换并返回'), j(modeConfirm));
  await js(`window.__galaxianDebug.triggerAction('mode-cancel'); true`);
  await sleep(120);
  const modeCancel = await js(`(() => { const s = window.__galaxianDebug.snapshot(); return { ui: s.ui, mode: s.mode }; })()`);
  check('模式切换取消后恢复运行且仍为经典模式', modeCancel.ui === 'running' && modeCancel.mode === 'classic', j(modeCancel));
  await js(`window.__galaxianDebug.pause(); true`);
  await sleep(60);
  await js(`window.__galaxianDebug.triggerAction('switch-mode'); true`);
  await sleep(60);
  await js(`window.__galaxianDebug.triggerAction('mode-confirm'); true`);
  await sleep(120);
  const modeSwitched = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot();
    const shell = document.querySelector('.mod-galaxian-root .brick-shell');
    return { ui: s.ui, mode: s.mode, overlay: s.overlayView, theme: shell.dataset.brickTheme, lcd: document.querySelector('.gx-lcd').dataset.gxMode,
      pressed: [...document.querySelectorAll('.gx-mode-button')].map((b) => [b.dataset.mode, b.getAttribute('aria-pressed')]),
      stored: localStorage.getItem('mod-galaxian-mode-v1'), text: d.getOverlayText() }; })()`);
  check('确认切换异变：回到待机且模式为 mutant，机壳 galaxian-mutant、LCD 霓虹主题、分段选中霓虹、写入 mod-galaxian-mode-v1',
    modeSwitched.ui === 'idle' && modeSwitched.mode === 'mutant' && modeSwitched.overlay === 'idle'
      && modeSwitched.theme === 'galaxian-mutant' && modeSwitched.lcd === 'mutant'
      && j(modeSwitched.pressed) === j([['classic', 'false'], ['mutant', 'true']])
      && modeSwitched.stored === '"mutant"' && JSON.parse(modeSwitched.stored) === 'mutant'
      && modeSwitched.text.includes('同规则霓虹高精版'), j(modeSwitched));

  // 异变开局 + 双发 + 霓虹画面
  await js(`document.querySelector('#mod-gx-start').click(); true`);
  await sleep(250);
  const mutantStart = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return {
    ui: s.ui, mode: s.mode, badge: document.querySelector('#mod-gx-badge').textContent,
    status: document.querySelector('#mod-gx-status-text').textContent,
    wave: s.game.wave, enemies: s.game.enemies.length, view: d.view() }; })()`);
  check('异变「霓虹蜂群」开局：徽章霓虹蜂群、状态条俯冲 0/3、46 只、12×22 全宽战场',
    mutantStart.ui === 'running' && mutantStart.mode === 'mutant' && mutantStart.badge === '霓虹蜂群'
      && mutantStart.status.includes('WAVE 1') && mutantStart.status.includes('俯冲 0/3')
      && mutantStart.enemies === 46 && approx(mutantStart.view.pfW / mutantStart.view.pfH, 12 / 22, 0.01), j(mutantStart));
  await js(`window.__galaxianDebug.freeze(); true`);
  await js(`(() => { const g = window.__galaxianDebug.game(); g.phase = 'wave'; g.phaseMs = 0; g.diveTimerMs = 99999; g.convoyTimerMs = 99999; g.bullets = []; g.player.fireCooldownMs = 0; return true; })()`);
  await js(`window.__galaxianDebug.step(16, { fire: true }); true`);
  await js(`window.__galaxianDebug.step(160, { fire: true }); true`);
  const mutantHold = await js(`(() => { const g = window.__galaxianDebug.game(); return { playerBullets: g.bullets.filter((b) => b.owner === 'player').length }; })()`);
  check('异变模式按住 FIRE 可同屏 2 发连射', mutantHold.playerBullets === 2, j(mutantHold));
  await js(`(() => { const g = window.__galaxianDebug.game(); g.bullets = []; return true; })()`);
  await js(`window.__galaxianDebug.drawNow(); true`);
  const mutantSat = await js(`(() => {
    const c = document.querySelector('#mod-gx-canvas'); const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let sat = 0, bright = 0, total = 0, sum = 0;
    for (let i = 0; i < d.length; i += 16) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 80) sat += 1;
      const avg = (r + g + b) / 3; sum += avg;
      if (avg > 150) bright += 1;
      total += 1;
    }
    return { sat, bright, total, avg: sum / total };
  })()`);
  check('异变画面升级为霓虹高精矢量发光：大量高饱和彩色像素 + 高亮核心像素，深蓝黑扫描线底',
    mutantSat.sat > 120 && mutantSat.bright > 30 && mutantSat.avg < 100 && mutantSat.total > 20000, j(mutantSat));
  await t.shot('04-mutant-play-390.png');

  // 注入经典旗舰护航俯冲（第 2 波上限 3：旗舰 + 2 架红护卫）
  await js(`(() => {
    const d = window.__galaxianDebug;
    d.toIdle(); d.setMode('classic'); d.start(); d.freeze();
    const g = d.game();
    d.step(1000, {});
    g.wave = 2;
    g.convoyTimerMs = 16; g.diveTimerMs = 99999;
    d.step(16, {});
    const flag = g.enemies.find((e) => e.type === 'flagship' && e.phase === 'dive');
    const escorts = g.enemies.filter((e) => e.convoyLeader === flag.id);
    g.bullets = []; g.fx = []; g.player.invulnMs = 0;
    flag.x = 4.9; flag.y = 5.6;
    escorts.forEach((e, i) => { e.x = i === 0 ? 2.1 : 7.6; e.y = i === 0 ? 8.8 : 9.6; });
    const gone = g.enemies.filter((e) => e.type === 'blue' && e.row === 5 && (e.col === 0 || e.col === 9));
    g.enemies = g.enemies.filter((e) => !gone.includes(e));
    g.score = 180; g.destroyed = 2;
    g.fx.push({ kind: 'boom', x: 0.8, y: 6.2, ms: 130, dur: 300, enemyType: 'blue' });
    g.fx.push({ kind: 'boom', x: 8.4, y: 5.9, ms: 190, dur: 300, enemyType: 'blue' });
    d.refresh();
    return true;
  })()`);
  await sleep(260);
  const convoyShotState = await js(`(() => { const s = window.__galaxianDebug.snapshot(); return { ui: s.ui, mode: s.mode, lives: s.game.lives, score: s.game.score, remaining: s.game.enemies.length,
    divers: s.game.enemies.filter((e) => e.phase === 'dive').map((e) => [e.type, e.escortOf || 0]),
    status: document.querySelector('#mod-gx-status-text').textContent, hearts: document.querySelector('#mod-gx-lives').textContent.trim() }; })()`);
  check('注入检查：经典第 2 波旗舰带 2 架红护卫俯冲，同屏 3 只不超上限 3、生命 3 条完整、状态条同步',
    convoyShotState.ui === 'running' && convoyShotState.mode === 'classic' && convoyShotState.lives === 3
      && convoyShotState.score === 180 && convoyShotState.remaining === 44
      && convoyShotState.divers.some((e) => e[0] === 'flagship') && convoyShotState.divers.filter((e) => e[0] === 'red').length === 2
      && convoyShotState.divers.length === 3 && convoyShotState.hearts === '♥♥♥'
      && convoyShotState.status.includes('俯冲 3/3') && !convoyShotState.status.includes('3/2'),
    j(convoyShotState));
  await t.shot('05-classic-convoy-390.png');

  // 注入异变高光状态（旗舰护航俯冲 + 两发发光弹 + 爆炸 + 450 分）
  await js(`(() => {
    const d = window.__galaxianDebug;
    d.toIdle(); d.setMode('mutant'); d.start(); d.freeze();
    const g = d.game();
    d.step(900, {});
    g.convoyTimerMs = 16; g.diveTimerMs = 99999;
    d.step(16, {});
    const flag = g.enemies.find((e) => e.type === 'flagship' && e.phase === 'dive');
    const escorts = g.enemies.filter((e) => e.convoyLeader === flag.id);
    g.bullets = []; g.fx = []; g.player.invulnMs = 0;
    flag.x = 4.9; flag.y = 5.2;
    escorts.forEach((e, i) => { e.x = i === 0 ? 1.8 : 7.9; e.y = i === 0 ? 8.2 : 8.8; });
    const gone = g.enemies.filter((e) => e.type === 'blue' && e.row === 5 && (e.col === 0 || e.col === 9));
    g.enemies = g.enemies.filter((e) => !gone.includes(e));
    g.score = 450; g.destroyed = 2;
    g.bullets.push({ owner: 'player', x: g.player.x + 1.35, y: 15.6, w: 0.24, h: 0.72, speedMs: 30 });
    g.bullets.push({ owner: 'player', x: g.player.x + 0.65, y: 13.2, w: 0.24, h: 0.72, speedMs: 30 });
    g.fx.push({ kind: 'boom', x: 0.7, y: 6.1, ms: 130, dur: 300, enemyType: 'blue' });
    g.fx.push({ kind: 'boom', x: 8.4, y: 5.8, ms: 150, dur: 300, enemyType: 'red' });
    d.refresh();
    return true;
  })()`);
  await sleep(260);
  const mutantConvoy = await js(`(() => { const s = window.__galaxianDebug.snapshot(); return { mode: s.mode, lives: s.game.lives, score: s.game.score, remaining: s.game.enemies.length,
    divers: s.game.enemies.filter((e) => e.phase === 'dive').map((e) => e.type), bullets: s.game.bullets.length, hearts: document.querySelector('#mod-gx-lives').textContent.trim() }; })()`);
  check('注入检查：异变第 1 波旗舰带 2 架护卫 + 2 发发光弹 + 爆炸特效，生命 3 条、剩余 44、450 分',
    mutantConvoy.mode === 'mutant' && mutantConvoy.divers.length === 3
      && mutantConvoy.divers.filter((t) => t === 'red').length === 2 && mutantConvoy.bullets === 2
      && mutantConvoy.lives === 3 && mutantConvoy.remaining === 44 && mutantConvoy.score === 450 && mutantConvoy.hearts === '♥♥♥',
    j(mutantConvoy));
  await t.shot('06-mutant-convoy-390.png');

  // HUD 更新
  const hudUpdate = await js(`(() => {
    const d = window.__galaxianDebug; d.toIdle(); d.setMode('classic'); d.start(); d.freeze();
    const g = d.game(); g.score = 2480; g.wave = 3; g.lives = 2; g.escapedThisWave = 1;
    g.enemies = g.enemies.slice(0, 7);
    d.refresh();
    return { score: document.querySelector('#mod-gx-score').textContent, hi: document.querySelector('#mod-gx-best').textContent,
      wave: document.querySelector('#mod-gx-wave').textContent, left: document.querySelector('#mod-gx-left').textContent,
      hearts: document.querySelector('#mod-gx-lives').textContent.trim(), status: document.querySelector('#mod-gx-status-text').textContent,
      aria: document.querySelector('#mod-gx-canvas').getAttribute('aria-label') };
  })()`);
  check('HUD 同步：SCORE 6 位 002480、HI 随当前分 002480、WAVE 3、剩余 7、生命 ♥♥、状态条更新',
    hudUpdate.score === '002480' && hudUpdate.hi === '002480' && hudUpdate.wave === '3'
      && hudUpdate.left === '7' && hudUpdate.hearts === '♥♥' && hudUpdate.status.includes('WAVE 3') && hudUpdate.status.includes('剩余 7'),
    j(hudUpdate));

  // 结算层、NEW BEST、双模式独立最高分、再来一局
  await js(`(() => {
    const d = window.__galaxianDebug; const g = d.game();
    g.score = 1240; g.wave = 4; g.destroyed = 12; g.lives = 1; g.player.invulnMs = 0;
    g.phase = 'wave'; g.phaseMs = 0;
    g.bullets = [{ owner: 'enemy', x: g.player.x + 1.2, y: g.player.y + 0.4, w: 0.24, h: 0.5, speedMs: 65, from: 'blue' }];
    d.step(16, {});
    return true;
  })()`);
  const overState = await js(`(() => {
    const d = window.__galaxianDebug; const s = d.snapshot();
    return { ui: s.ui, overlay: s.overlayView, text: d.getOverlayText(),
      storedClassic: localStorage.getItem('mod-galaxian-best'), storedMutant: localStorage.getItem('mod-galaxian-best-mutant'),
      overlayHidden: document.querySelector('#mod-gx-overlay').hidden,
      view: document.querySelector('#mod-gx-canvas').getBoundingClientRect() };
  })()`);
  check('生命耗尽结算层：GAME OVER / SCORE 001240 / HI 001240 / NEW BEST / WAVE 4 / DESTROYED 12 / 再来一局 / 返回标题',
    overState.ui === 'over' && overState.overlay === 'over' && overState.overlayHidden === false
      && overState.text.includes('GAME OVER') && overState.text.includes('001240') && overState.text.includes('NEW BEST')
      && overState.text.includes('WAVE') && overState.text.includes('4') && overState.text.includes('DESTROYED')
      && overState.text.includes('12') && overState.text.includes('再来一局') && overState.text.includes('返回标题'),
    overState.text);
  check('结算写入经典独立最高分 mod-galaxian-best=1240，异变最高分未写入',
    overState.storedClassic === '1240' && overState.storedMutant === null, j({ c: overState.storedClassic, m: overState.storedMutant }));
  await sleep(260);
  await t.shot('07-classic-over-390.png');
  await js(`window.__galaxianDebug.triggerAction('retry'); true`);
  await sleep(160);
  const retried = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return { ui: s.ui, score: s.game.score, wave: s.game.wave, lives: s.game.lives, hi: document.querySelector('#mod-gx-best').textContent, scoreText: document.querySelector('#mod-gx-score').textContent }; })()`);
  check('结算「再来一局」重开：running、SCORE 000000、WAVE 1、3 条命，HI 保留 001240',
    retried.ui === 'running' && retried.score === 0 && retried.scoreText === '000000' && retried.wave === 1 && retried.lives === 3 && retried.hi === '001240',
    j(retried));

  // 异变独立最高分
  await js(`(() => {
    const d = window.__galaxianDebug; d.toIdle(); d.setMode('mutant'); d.start(); d.freeze();
    const g = d.game(); g.score = 1665; g.wave = 2; g.destroyed = 8; g.lives = 1; g.player.invulnMs = 0;
    g.phase = 'wave'; g.phaseMs = 0;
    g.bullets = [{ owner: 'enemy', x: g.player.x + 1.2, y: g.player.y + 0.4, w: 0.24, h: 0.5, speedMs: 78, from: 'blue' }];
    d.step(16, {});
    return true;
  })()`);
  const overMutant = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return { ui: s.ui, mode: s.mode, text: d.getOverlayText(),
    cm: localStorage.getItem('mod-galaxian-best-mutant'), cc: localStorage.getItem('mod-galaxian-best') }; })()`);
  check('异变结算写入独立最高分 mod-galaxian-best-mutant=1665，经典最高分仍为 1240，NEW BEST 生效',
    overMutant.ui === 'over' && overMutant.mode === 'mutant' && overMutant.cm === '1665' && overMutant.cc === '1240'
      && overMutant.text.includes('1665') && overMutant.text.includes('NEW BEST'), j(overMutant));
  await sleep(260);
  await t.shot('08-mutant-over-390.png');
  await js(`window.__galaxianDebug.triggerAction('idle'); true`);
  await sleep(120);
  const idleMutant = await js(`(() => { const d = window.__galaxianDebug; return { ui: d.snapshot().ui, mode: d.snapshot().mode, text: d.getOverlayText() }; })()`);
  check('结算「返回标题」回到待机并保留异变模式，待机最高分显示 001665',
    idleMutant.ui === 'idle' && idleMutant.mode === 'mutant' && idleMutant.text.includes('最高分 001665'), j(idleMutant));

  // 刷新后设置与最高分仍保留
  await t.goto('', 250);
  await t.goto('game/galaxian', 500);
  await waitFor(`Boolean(window.__galaxianDebug)`, 9000, 100);
  await sleep(150);
  const reloadState = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return { mode: s.mode, best: s.best, text: d.getOverlayText(), theme: document.querySelector('.mod-galaxian-root .brick-shell').dataset.brickTheme }; })()`);
  check('刷新后本地存档恢复：模式霓虹、经典/异变最高分分别 1240 / 1665、机壳保持 galaxian-mutant',
    reloadState.mode === 'mutant' && reloadState.best.classic === 1240 && reloadState.best.mutant === 1665
      && reloadState.theme === 'galaxian-mutant' && reloadState.text.includes('最高分 001665'), j(reloadState));

  // 窄屏 375 / 360×640 / 360×740 / 320 布局
  for (const vp of [
    { name: '375×667', w: 375, h: 667, minCell: 14, short: true },
    { name: '360×640', w: 360, h: 640, minCell: 13, short: true },
    { name: '360×740', w: 360, h: 740, minCell: 12, short: false },
    { name: '320×568', w: 320, h: 568, minCell: 10, short: true }
  ]) {
    await t.setViewport(vp.w, vp.h, { mobile: true, touch: true });
    await t.goto('game/galaxian', 350);
    await waitFor(`Boolean(window.__galaxianDebug)`, 9000, 100);
    await sleep(200);
    await js(`window.__galaxianDebug.toIdle(); window.__galaxianDebug.setMode('classic'); window.__galaxianDebug.start(); true`);
    await sleep(1100);
    const info = await js(`(() => {
      const d = window.__galaxianDebug; const s = d.snapshot(); const v = d.view();
      const root = document.querySelector('.mod-galaxian-root').getBoundingClientRect();
      const lcd = document.querySelector('.gx-lcd').getBoundingClientRect();
      const field = document.querySelector('.gx-field').getBoundingClientRect();
      const canvas = document.querySelector('#mod-gx-canvas').getBoundingClientRect();
      const hud = document.querySelector('.gx-hud');
      const status = document.querySelector('#mod-gx-status');
      return { ui: s.ui, wave: s.game.wave, enemies: s.game.enemies.length, W: v.W, H: v.H, cell: v.cell,
        pfW: v.pfW, pfH: v.pfH,
        scrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight,
        rootBottom: root.bottom, rootTop: root.top, lcdBottom: lcd.bottom, fieldW: field.width, fieldH: field.height,
        centerDelta: Math.abs((canvas.left - field.left) - (field.right - canvas.right)),
        hudDir: getComputedStyle(hud).flexDirection, statusDisplay: getComputedStyle(status).display,
        phase: s.game.phase, canvasCssW: canvas.width, canvasCssH: canvas.height };
    })()`);
    check(`${vp.name} 竖屏：一屏可玩、无横向溢出、12:22 整格战场 ${vp.w <= 320 ? '≥10' : `≥${vp.minCell}`}px 居中（实际 ${info.cell}px → ${info.W}×${info.H}）`,
      info.ui === 'running' && info.enemies === 46 && info.scrollW <= info.innerW + 1
        && info.rootTop >= 0 && info.rootBottom <= info.innerH + 1 && info.lcdBottom <= info.innerH + 1
        && info.W === info.cell * 12 && info.H === info.cell * 22 && info.W * 22 === info.H * 12
        && info.pfW === info.W && info.pfH === info.H && info.cell >= vp.minCell
        && info.canvasCssW === info.W && info.canvasCssH === info.H
        && info.fieldW >= info.W && info.fieldH >= info.H && info.centerDelta <= 1.5,
      j(info));
    if (vp.short) {
      check(`${vp.name} 矮屏压缩：HUD 压成单行、底部状态条隐藏（max-height ≤ 690px），把最大高度让给战场`,
        info.hudDir === 'row' && info.statusDisplay === 'none', j({ hudDir: info.hudDir, statusDisplay: info.statusDisplay }));
    } else {
      check(`${vp.name} 非矮屏：保持两行 HUD + 底部状态条`, info.hudDir === 'column' && info.statusDisplay === 'flex', j({ hudDir: info.hudDir, statusDisplay: info.statusDisplay }));
    }
    if (vp.w === 375) await t.shot('09-classic-375.png');
    if (vp.name === '360×640') await t.shot('10-classic-360x640.png');
    if (vp.w <= 320) await t.shot('11-classic-320.png');
  }

  // 横屏 844×390
  await t.setViewport(844, 390, { mobile: true, touch: true });
  await t.goto('game/galaxian', 350);
  await waitFor(`Boolean(window.__galaxianDebug)`, 9000, 100);
  await sleep(200);
  await js(`window.__galaxianDebug.toIdle(); window.__galaxianDebug.setMode('classic'); window.__galaxianDebug.start(); true`);
  await sleep(1150);
  await t.shot('12-landscape-run-844x390.png');
  await js(`window.__galaxianDebug.pause(); true`);
  await sleep(100);
  const landscape = await js(`(() => {
    const d = window.__galaxianDebug; const s = d.snapshot(); const v = d.view();
    const shell = document.querySelector('.mod-galaxian-root .brick-shell');
    const cs = getComputedStyle(shell);
    const root = document.querySelector('.mod-galaxian-root').getBoundingClientRect();
    const startBtn = document.querySelector('[data-gx-action="resume"]');
    const field = document.querySelector('.gx-field').getBoundingClientRect();
    const canvas = document.querySelector('#mod-gx-canvas').getBoundingClientRect();
    return { ui: s.ui, overlay: s.overlayView, shellDir: cs.flexDirection, shellW: shell.getBoundingClientRect().width,
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight,
      rootBottom: root.bottom, W: v.W, H: v.H, cell: v.cell, pfW: v.pfW, pfH: v.pfH, rootH: root.height,
      fieldW: field.width, fieldH: field.height, centerDelta: Math.abs((canvas.left - field.left) - (field.right - canvas.right)),
      primaryVisible: Boolean(startBtn) && startBtn.getBoundingClientRect().bottom <= innerHeight + 1 };
  })()`);
  check('844×390 横屏：共享外壳走横向宽机身（shell flex-direction row，≤560 宽）、无横向溢出、暂停层按钮可见',
    landscape.ui === 'paused' && landscape.overlay === 'paused' && landscape.shellDir === 'row'
      && landscape.shellW <= 560 && landscape.scrollW <= landscape.innerW + 1
      && landscape.rootBottom <= landscape.innerH + 1 && landscape.primaryVisible,
    j(landscape));
  check('844×390 横屏战场：12:22 整格 120×220（每格 10px）居中于左侧 LCD，高度受限时不再拉宽出大块斜纹死区',
    landscape.W === 120 && landscape.H === 220 && landscape.cell === 10 && landscape.pfW === 120 && landscape.pfH === 220
      && landscape.fieldW >= 120 && landscape.fieldH >= 220 && landscape.centerDelta <= 1.5,
    j({ W: landscape.W, H: landscape.H, cell: landscape.cell, field: [landscape.fieldW, landscape.fieldH], centerDelta: landscape.centerDelta }));
  await t.shot('13-landscape-paused-844x390.png');

  // 桌面 1280×900
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('game/galaxian', 350);
  await waitFor(`Boolean(window.__galaxianDebug)`, 9000, 100);
  await sleep(200);
  await js(`window.__galaxianDebug.toIdle(); window.__galaxianDebug.setMode('classic'); window.__galaxianDebug.start(); true`);
  await sleep(1250);
  await js(`window.__galaxianDebug.freeze(); true`);
  await js(`(() => { const r = document.querySelector('.mod-galaxian-root').getBoundingClientRect(); window.scrollTo({ top: r.top + window.scrollY - 112, behavior: 'instant' }); return true; })()`);
  await sleep(260);
  const desktop = await js(`(() => {
    const d = window.__galaxianDebug; const v = d.view(); const root = document.querySelector('.mod-galaxian-root').getBoundingClientRect();
    const shell = document.querySelector('.mod-galaxian-root .brick-shell').getBoundingClientRect();
    const lcd = document.querySelector('.gx-lcd').getBoundingClientRect();
    const field = document.querySelector('.gx-field').getBoundingClientRect();
    const canvas = document.querySelector('#mod-gx-canvas').getBoundingClientRect();
    return { rootW: root.width, shellW: shell.width, lcdW: lcd.width, lcdH: lcd.height,
      rootTop: root.top, rootBottom: root.bottom, innerH: innerHeight,
      W: v.W, H: v.H, cell: v.cell, pfW: v.pfW, pfH: v.pfH,
      fieldW: field.width, fieldH: field.height, centerDelta: Math.abs((canvas.left - field.left) - (field.right - canvas.right)),
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth };
  })()`);
  check('1280×900 桌面：机身 max-width ≤ 440，滚入视野后整机一屏完整（rootTop ≥ 0、rootBottom ≤ 视口高）、无横向溢出',
    desktop.shellW <= 440 && desktop.rootW <= 450 && desktop.rootTop >= 96 && desktop.rootBottom <= desktop.innerH + 1
      && desktop.scrollW <= desktop.innerW + 1, j(desktop));
  check('1280×900 桌面战场：12:22 整格 192×352（每格 16px）居中于 LCD，无内部留白死区',
    desktop.W === 192 && desktop.H === 352 && desktop.cell === 16 && desktop.pfW === 192 && desktop.pfH === 352
      && desktop.fieldW >= 192 && desktop.fieldH >= 352 && desktop.centerDelta <= 1.5, j({ W: desktop.W, H: desktop.H, cell: desktop.cell }));
  await t.shot('14-desktop-1280.png');

  // 游戏大厅封面与入口
  await t.goto('arcade', 600);
  await sleep(350);
  await js(`(() => { const a = document.querySelector('a.module-card__link[href="#game/galaxian"]'); if (a) a.closest('.module-card').scrollIntoView({ block: 'center', behavior: 'instant' }); return true; })()`);
  await sleep(900);
  const lobby = await js(`(() => {
    const link = document.querySelector('a.module-card__link[href="#game/galaxian"]');
    const card = link ? link.closest('.module-card') : null;
    const img = card ? card.querySelector('.module-card__img') : null;
    const title = card ? card.querySelector('.module-card__title')?.textContent.trim() : '';
    const index = card ? card.querySelector('.module-card__index')?.textContent.trim() : '';
    const summary = card ? card.querySelector('.module-card__summary')?.textContent.trim() : '';
    return { link: Boolean(link), title, index, summary,
      img: Boolean(img), src: img ? img.getAttribute('src') : null,
      imgLoaded: img ? img.complete && img.naturalWidth > 0 : false, nw: img ? img.naturalWidth : 0 };
  })()`);
  check('游戏大厅出现第 14 款「小蜜蜂」卡片（GAME_14、标题、简介、封面 assets/covers/galaxian.svg 加载成功）',
    lobby.link && lobby.title === '小蜜蜂' && lobby.index === 'GAME_14' && lobby.summary.includes('小蜜蜂')
      && lobby.img && lobby.src === 'assets/covers/galaxian.svg' && lobby.imgLoaded, j(lobby));
  await t.shot('15-lobby-galaxian-1280.png');

  // 减弱动效
  await t.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/galaxian', 350);
  await waitFor(`Boolean(window.__galaxianDebug)`, 9000, 100);
  await sleep(200);
  await js(`window.__galaxianDebug.toIdle(); window.__galaxianDebug.setMode('mutant'); window.__galaxianDebug.start(); true`);
  await sleep(1100);
  const reduced = await js(`(() => { const d = window.__galaxianDebug; const s = d.snapshot(); return {
    matches: matchMedia('(prefers-reduced-motion: reduce)').matches,
    ui: s.ui, mode: s.mode, enemies: s.game.enemies.length,
    lcdAfter: getComputedStyle(document.querySelector('.gx-lcd'), '::after').display,
    scanDisplay: document.querySelector('.gx-scanline') ? true : false,
    view: d.view()
  }; })()`);
  check('减弱动效（prefers-reduced-motion: reduce）：对局正常运行、霓虹扫描线叠层关闭',
    reduced.matches && reduced.ui === 'running' && reduced.mode === 'mutant' && reduced.enemies === 46
      && reduced.lcdAfter === 'none' && reduced.view.W === 192 && reduced.view.H === 352, j(reduced));
  await t.send('Emulation.setEmulatedMedia', { features: [] });

  // 离场清理
  await t.goto('', 400);
  await sleep(200);
  const cleaned = await js(`({ debug: typeof window.__galaxianDebug, root: Boolean(document.querySelector('.mod-galaxian-root')), modeMarker: Boolean(document.querySelector('.gx-lcd')) })`);
  check('离开小蜜蜂路由：调试钩子与游戏 DOM 清理干净，无残留或运行时报错',
    cleaned.debug === 'undefined' && cleaned.root === false && cleaned.modeMarker === false && t.runtimeErrors.length === 0,
    j({ cleaned, errors: t.runtimeErrors }));

  code = 0;
} catch (error) {
  console.error('TEST ERROR:', error);
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
