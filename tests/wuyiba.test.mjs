/**
 * 吴一把（WU_YIBA.EXE）回归：
 * - 纯规则：6 猫被动 / 克制循环 / 完美拆招 / 连击炸毛 / 六猫大招 / 敌方大招打断 /
 *   异变三事件 / 残血贴脸三连 / 称号与星级
 * - 浏览器：选猫 / 换对手 / 模式切换确认 / 对局中切游戏暂停恢复 / 键盘与按钮出招 /
 *   走位冷却 / 胜利结算与本地记录 / 再吴一把 / 手机竖屏自然流式布局、触摸滚动与
 *   380×682 真机可用视口 / 390×844 / 360×640 / 320×568 / 844×390 无溢出 /
 *   路由清理
 */
import assert from 'node:assert/strict';
import {
  CATS,
  CAT_MAP,
  MOVES,
  ULT_COST,
  ULT_WINDUP_MS,
  BASE_ROUND_MS,
  counterOf,
  perfectWindowFor,
  isPerfectTiming,
  createFighter,
  createBattleState,
  outgoingDamage,
  incomingAdjusted,
  resolveRound,
  prepareRound,
  castPlayerUlt,
  executeEnemyUlt,
  makeTripleSequence,
  applyTripleSuccess,
  applyTripleFail,
  computeResult,
  randomOtherCat,
  pickArena
} from '../modules/games/wuyiba.js';
import { launchTestSite, sleep } from './helpers/browser.mjs';

let purePassed = 0;
let pureFailed = 0;

function check(label, fn) {
  try {
    fn();
    purePassed += 1;
    console.log(`PASS ${label}`);
  } catch (error) {
    pureFailed += 1;
    console.log(`FAIL ${label} :: ${error?.message || error}`);
  }
}

function setRound(state, enemyMove = 'sass', extra = {}) {
  state.currentRound = { kind: 'normal', enemyMove, durationMs: 2400, ...extra };
  return state;
}

/* ==========================================================================
   1. Pure rules
   ========================================================================== */

check('6 只猫元数据齐全且 id 唯一，均带被动 / 大招 / 大招打断键', () => {
  assert.equal(CATS.length, 6);
  const ids = CATS.map((cat) => cat.id);
  assert.equal(new Set(ids).size, 6);
  for (const cat of CATS) {
    assert.ok(cat.name && cat.breed && cat.role && cat.quote);
    assert.ok(cat.passiveName && cat.passiveDesc);
    assert.ok(cat.ultName && cat.ultDesc);
    assert.ok(MOVES[cat.ultCounter], `${cat.id} 缺少合法 ultCounter`);
    assert.ok(cat.stats && Object.keys(cat.stats).length === 4);
  }
});

check('克制循环：重吼 > 碎嘴 > 哈气 > 重吼', () => {
  assert.equal(counterOf('roar'), 'hiss');
  assert.equal(counterOf('sass'), 'roar');
  assert.equal(counterOf('hiss'), 'sass');
  assert.equal(counterOf('dodge'), null);
  assert.equal(outgoingDamage('jimi', createFighter('laowu'), 'dodge'), 0);
});

check('完美窗口：基础 650ms，基米 +15% 更宽', () => {
  assert.equal(perfectWindowFor('laowu'), 650);
  assert.equal(perfectWindowFor('jimi'), Math.round(650 * 1.15));
  assert.equal(isPerfectTiming(650, 'laowu'), true);
  assert.equal(isPerfectTiming(651, 'laowu'), false);
  assert.equal(isPerfectTiming(perfectWindowFor('jimi'), 'jimi'), true);
  assert.equal(isPerfectTiming(perfectWindowFor('jimi') + 1, 'jimi'), false);
  assert.equal(isPerfectTiming(0, 'jimi'), false);
});

check('伤害被动：老吴重吼 +15%，奥利奥碎嘴 +3，蓝胖减伤 10%，奶盖护盾减伤 35%', () => {
  const jimi = createFighter('jimi');
  assert.equal(outgoingDamage('laowu', jimi, 'roar', { perfect: false }), 12);
  assert.equal(outgoingDamage('laowu', jimi, 'roar', { perfect: true }), 24);
  assert.equal(outgoingDamage('orion', jimi, 'sass', { perfect: false }), 9);
  assert.equal(outgoingDamage('orion', jimi, 'sass', { perfect: true }), 18);
  assert.equal(outgoingDamage('laowu', createFighter('lanpang'), 'roar'), 11);
  const naigai = createFighter('naigai');
  naigai.shieldTurns = 2;
  assert.equal(outgoingDamage('laowu', naigai, 'roar'), 8);
  assert.equal(incomingAdjusted(naigai, 20, { ignoreShield: true }), 20);
  assert.equal(incomingAdjusted(createFighter('lanpang'), 10), 9);
});

check('拆招结算：完美 +18 能量且伤害 ×2；奶盖完美回 2 气势；连击 3 触发额外 +8', () => {
  const state = createBattleState({ playerId: 'naigai', enemyId: 'lanpang' });
  state.player.hp = 50;
  // 奶盖 roar 对蓝胖：10*0.9=9，完美 18；同时触发奶盖完美 +2
  setRound(state, 'sass');
  const perfect = resolveRound(state, 'roar', { perfect: true });
  assert.equal(perfect.outcome, 'perfect');
  assert.equal(perfect.damageToEnemy, 18);
  assert.equal(perfect.healed, 2);
  assert.equal(state.player.hp, 52);
  assert.equal(state.player.energy, 18);
  assert.equal(state.combo, 1);
  assert.equal(state.perfects, 1);
  assert.equal(state.currentRound, null);

  // 连击 3：用老吴 vs 蓝胖，每回合重吼完美 22；3 次后能量 18*3 + 8 = 62
  const comboState = createBattleState({ playerId: 'laowu', enemyId: 'lanpang' });
  for (let i = 1; i <= 3; i += 1) {
    setRound(comboState, 'sass');
    const res = resolveRound(comboState, 'roar', { perfect: true });
    assert.equal(res.outcome, 'perfect');
    assert.equal(comboState.combo, i);
  }
  assert.equal(comboState.maxCombo, 3);
  assert.equal(comboState.perfects, 3);
  assert.equal(comboState.player.energy, 62);
  assert.equal(comboState.enemy.hp, 115 - 22 * 3);
});

check('按错 / 超时：吃敌方伤害、连击清零、双方能量变化；走位闪避任意招', () => {
  const state = createBattleState({ playerId: 'jimi', enemyId: 'laowu' });
  setRound(state, 'roar');
  const wrong = resolveRound(state, 'roar', { perfect: false });
  assert.equal(wrong.outcome, 'wrong');
  // 老吴重吼 vs 基米（无减伤）= round(11.5)=12；护盾/破绽都无
  assert.equal(wrong.damageToPlayer, 12);
  assert.equal(state.combo, 0);
  assert.equal(state.player.energy, 6);
  assert.equal(state.enemy.energy, 8);

  const timeoutState = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
  setRound(timeoutState, 'hiss');
  const timeout = resolveRound(timeoutState, null, { perfect: false });
  assert.equal(timeout.outcome, 'timeout');
  assert.equal(timeout.damageToPlayer, 9);
  assert.equal(timeoutState.player.energy, 6);

  const dodgeState = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
  setRound(dodgeState, 'roar');
  const dodge = resolveRound(dodgeState, 'dodge', { perfect: false });
  assert.equal(dodge.outcome, 'dodge');
  assert.equal(dodge.damageToPlayer, 0);
  assert.equal(dodge.energyPlayer, 10);
  assert.equal(dodgeState.dodgeCooldown, 3);
  assert.equal(dodgeState.combo, 0);
});

check('走位冷却：普通猫休 2 回合，煤球被动只休 1 回合', () => {
  const state = createBattleState({ playerId: 'laowu', enemyId: 'jimi', rng: () => 0.5 });
  setRound(state, 'roar');
  resolveRound(state, 'dodge');
  assert.equal(state.dodgeCooldown, 3);
  prepareRound(state);
  assert.equal(state.dodgeCooldown, 2);
  prepareRound(state);
  assert.equal(state.dodgeCooldown, 1);
  prepareRound(state);
  assert.equal(state.dodgeCooldown, 0);

  const meiqiu = createBattleState({ playerId: 'meiqiu', enemyId: 'jimi', rng: () => 0.5 });
  setRound(meiqiu, 'roar');
  resolveRound(meiqiu, 'dodge');
  assert.equal(meiqiu.dodgeCooldown, 2);
  prepareRound(meiqiu);
  assert.equal(meiqiu.dodgeCooldown, 1);
  prepareRound(meiqiu);
  assert.equal(meiqiu.dodgeCooldown, 0);
});

check('老吴大招：4 连吼每段 4 = 16，并让对手震懵跳过下一招', () => {
  const state = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
  state.player.energy = ULT_COST;
  const res = castPlayerUlt(state);
  assert.equal(res.hits.length, 4);
  assert.deepEqual(res.hits, [4, 4, 4, 4]);
  assert.equal(res.totalDamage, 16);
  assert.equal(state.enemy.hp, 92 - 16);
  assert.equal(state.enemy.stunTurns, 1);
  assert.equal(state.player.energy, 0);
  assert.equal(state.ultsUsed, 1);

  const round = prepareRound(state);
  assert.equal(round.kind, 'stunnedEnemy');
  assert.equal(round.durationMs, 2200);
  const free = resolveRound(state, 'roar');
  assert.equal(free.outcome, 'freeHit');
  assert.equal(free.damageToEnemy, 6);
  assert.equal(state.enemy.hp, 92 - 16 - 6);
  assert.equal(state.player.energy, 6);
  const next = prepareRound(state);
  assert.equal(next.kind, 'normal');
});

check('基米大招：2 层眼镜蛇机动自动闪避并每次反击 9；层数耗尽后正常吃伤害', () => {
  const state = createBattleState({ playerId: 'jimi', enemyId: 'laowu' });
  state.player.energy = ULT_COST;
  const res = castPlayerUlt(state);
  assert.equal(res.stacks, 2);
  assert.equal(state.player.jimiStacks, 2);

  setRound(state, 'roar');
  const first = resolveRound(state, 'roar', { perfect: false });
  assert.equal(first.outcome, 'playerDodge');
  assert.equal(first.damageToPlayer, 0);
  assert.equal(first.damageToEnemy, 9);
  assert.equal(state.player.jimiStacks, 1);

  setRound(state, 'roar');
  const second = resolveRound(state, 'roar', { perfect: false });
  assert.equal(second.outcome, 'playerDodge');
  assert.equal(second.damageToEnemy, 9);
  assert.equal(state.player.jimiStacks, 0);

  setRound(state, 'roar');
  const third = resolveRound(state, 'roar', { perfect: false });
  assert.equal(third.outcome, 'wrong');
  assert.equal(third.damageToPlayer, 12);
});

check('煤球大招：造成 14 并偷取最多 30 能量；能量上限 100', () => {
  const state = createBattleState({ playerId: 'meiqiu', enemyId: 'jimi' });
  state.player.energy = ULT_COST;
  state.enemy.energy = 60;
  const res = castPlayerUlt(state);
  assert.equal(res.totalDamage, 14);
  assert.equal(res.steal, 30);
  assert.equal(state.enemy.energy, 30);
  assert.equal(state.player.energy, 30);

  state.player.energy = ULT_COST;
  state.enemy.energy = 12;
  const res2 = castPlayerUlt(state);
  assert.equal(res2.steal, 12);
  assert.equal(state.player.energy, 12);
  assert.equal(state.enemy.energy, 0);
});

check('奶盖大招：回复 18 气势 + 2 回合 35% 护盾，受击后护盾层数递减', () => {
  const state = createBattleState({ playerId: 'naigai', enemyId: 'laowu' });
  state.player.hp = 50;
  state.player.energy = ULT_COST;
  const res = castPlayerUlt(state);
  assert.equal(res.heal, 18);
  assert.equal(state.player.hp, 68);
  assert.equal(state.player.shieldTurns, 2);

  setRound(state, 'roar');
  const hit = resolveRound(state, 'sass', { perfect: false }); // sass 被 roar 克，按错
  // 老吴重吼 12，奶盖护盾 ×0.65 → 7.8 → 8
  assert.equal(hit.outcome, 'wrong');
  assert.equal(hit.damageToPlayer, 8);
  assert.equal(state.player.shieldTurns, 1);
});

check('奥利奥大招：6 段每段 4 共 24，无视护盾', () => {
  const state = createBattleState({ playerId: 'orion', enemyId: 'naigai' });
  state.player.energy = ULT_COST;
  state.enemy.shieldTurns = 2;
  const res = castPlayerUlt(state);
  assert.equal(res.hits.length, 6);
  assert.deepEqual(res.hits, [4, 4, 4, 4, 4, 4]);
  assert.equal(res.totalDamage, 24);
  assert.equal(state.enemy.hp, 108 - 24);
});

check('蓝胖大招：18 伤害 + 对手接下来 2 回合倒计时 ×1.35；敌方蓝胖大招使你倒计时 ×0.74', () => {
  const state = createBattleState({ playerId: 'lanpang', enemyId: 'jimi', rng: () => 0.9 });
  state.player.energy = ULT_COST;
  const res = castPlayerUlt(state);
  assert.equal(res.totalDamage, 18);
  assert.equal(state.enemy.slowTurns, 2);

  const r1 = prepareRound(state);
  assert.equal(r1.durationMs, Math.round(BASE_ROUND_MS * 1.35));
  assert.equal(state.enemy.slowTurns, 1);
  const r2 = prepareRound(state);
  assert.equal(r2.durationMs, Math.round(BASE_ROUND_MS * 1.35));
  assert.equal(state.enemy.slowTurns, 0);
  const r3 = prepareRound(state);
  assert.equal(r3.durationMs, BASE_ROUND_MS);

  const enemyLanpang = createBattleState({ playerId: 'laowu', enemyId: 'lanpang' });
  enemyLanpang.enemy.energy = ULT_COST;
  const ultRound = prepareRound(enemyLanpang);
  assert.equal(ultRound.kind, 'enemyUlt');
  assert.equal(ultRound.counter, 'hiss');
  assert.equal(ultRound.durationMs, ULT_WINDUP_MS);
  const hit = resolveRound(enemyLanpang, 'roar', { perfect: false }); // 按错，吃满大招
  assert.equal(hit.outcome, 'enemyUlt');
  // 蓝胖 18 × 玩家蓝胖? 玩家老吴无减伤 = 18
  assert.equal(hit.damageToPlayer, 18);
  assert.equal(enemyLanpang.player.slowTurns, 2);
  assert.equal(enemyLanpang.enemy.energy, 0);
  const slowed = prepareRound(enemyLanpang);
  assert.equal(slowed.durationMs, Math.round(BASE_ROUND_MS * 0.74));
  assert.equal(enemyLanpang.player.slowTurns, 1);
});

check('敌方大招：按对高亮键打断得 8 伤害 +12 能量；按错 / 超时吃满并清零敌方能量', () => {
  const state = createBattleState({ playerId: 'jimi', enemyId: 'laowu' });
  state.enemy.energy = ULT_COST;
  const round = prepareRound(state);
  assert.equal(round.kind, 'enemyUlt');
  assert.equal(round.counter, 'hiss');
  assert.equal(round.counterLabel, '哈——！');
  const interrupt = resolveRound(state, 'hiss');
  assert.equal(interrupt.outcome, 'interrupt');
  assert.equal(interrupt.damageToEnemy, 8);
  assert.equal(state.enemy.hp, 100 - 8);
  assert.equal(state.player.energy, 12);
  assert.equal(state.enemy.energy, 0);

  const timedOut = createBattleState({ playerId: 'jimi', enemyId: 'laowu' });
  timedOut.enemy.energy = ULT_COST;
  prepareRound(timedOut);
  const full = executeEnemyUlt(timedOut);
  assert.equal(full.outcome, 'enemyUlt');
  assert.equal(full.damageToPlayer, 16);
  assert.equal(timedOut.player.stunTurns, 1);
  assert.equal(timedOut.enemy.energy, 0);
  const stunned = prepareRound(timedOut);
  assert.equal(stunned.kind, 'stunnedPlayer');
  assert.equal(stunned.durationMs, 1100);
  const skipped = resolveRound(timedOut, 'roar');
  assert.equal(skipped.outcome, 'stunned');
  assert.equal(timedOut.player.hp, 92 - 16);
});

check('敌方大招镜像：基米叠 2 层、煤球偷能量、奶盖回血护盾、奥利奥无视护盾、老吴震懵', () => {
  const jimi = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
  jimi.enemy.energy = ULT_COST;
  prepareRound(jimi);
  const r = resolveRound(jimi, 'hiss'); // 基米大招需内个内个打断，按错
  assert.equal(r.outcome, 'enemyUlt');
  assert.equal(jimi.enemy.jimiStacks, 2);

  const meiqiu = createBattleState({ playerId: 'jimi', enemyId: 'meiqiu' });
  meiqiu.enemy.energy = ULT_COST;
  meiqiu.player.energy = 50;
  prepareRound(meiqiu);
  const m = resolveRound(meiqiu, 'roar'); // 煤球大招需老吴打断 → 这里按对！
  assert.equal(m.outcome, 'interrupt');

  meiqiu.player.energy = 50;
  meiqiu.enemy.energy = ULT_COST;
  meiqiu.currentRound = { kind: 'enemyUlt', durationMs: ULT_WINDUP_MS, counter: 'roar', ultName: CAT_MAP.meiqiu.ultName };
  const mFull = resolveRound(meiqiu, 'sass');
  assert.equal(mFull.outcome, 'enemyUlt');
  assert.equal(mFull.damageToPlayer, 14);
  assert.equal(mFull.steal, 30);
  assert.equal(meiqiu.enemy.energy, 30);
  assert.equal(meiqiu.player.energy, 20);

  const naigai = createBattleState({ playerId: 'laowu', enemyId: 'naigai' });
  naigai.enemy.hp = 60;
  naigai.enemy.energy = ULT_COST;
  prepareRound(naigai);
  const n = resolveRound(naigai, 'roar');
  assert.equal(n.outcome, 'enemyUlt');
  assert.equal(naigai.enemy.hp, 78);
  assert.equal(naigai.enemy.shieldTurns, 2);

  const orion = createBattleState({ playerId: 'naigai', enemyId: 'orion' });
  orion.player.shieldTurns = 2;
  orion.enemy.energy = ULT_COST;
  prepareRound(orion);
  const o = resolveRound(orion, 'sass');
  assert.equal(o.outcome, 'enemyUlt');
  assert.equal(o.damageToPlayer, 24);
});

check('异变事件：第 3 回合起触发一次；雾 2 回合、假动作 2 回合、王不见王双方满能量', () => {
  const classic = createBattleState({ playerId: 'laowu', enemyId: 'jimi', mode: 'classic', rng: () => 0.9 });
  for (let i = 0; i < 3; i += 1) {
    const round = prepareRound(classic);
    assert.equal(round.event, null);
    assert.equal(round.fog, false);
  }
  assert.equal(classic.mutantEventDone, false);

  const fog = createBattleState({ playerId: 'laowu', enemyId: 'jimi', mode: 'mutant', rng: () => 0.9 });
  fog.forcedMutantEvent = 'fog';
  prepareRound(fog);
  prepareRound(fog);
  const fog3 = prepareRound(fog);
  assert.equal(fog3.event, 'fog');
  assert.equal(fog3.fog, true);
  const fog4 = prepareRound(fog);
  assert.equal(fog4.fog, true);
  const fog5 = prepareRound(fog);
  assert.equal(fog5.fog, false);
  assert.equal(fog.mutantEventDone, true);

  const feint = createBattleState({ playerId: 'laowu', enemyId: 'jimi', mode: 'mutant', rng: () => 0.99 });
  feint.forcedMutantEvent = 'feint';
  prepareRound(feint);
  prepareRound(feint);
  const f3 = prepareRound(feint);
  assert.equal(f3.event, 'feint');
  assert.equal(f3.feint, true);
  assert.notEqual(f3.decoy, f3.enemyMove);
  const f4 = prepareRound(feint);
  assert.equal(f4.feint, true);
  const f5 = prepareRound(feint);
  assert.equal(f5.feint, false);

  const kings = createBattleState({ playerId: 'laowu', enemyId: 'jimi', mode: 'mutant', rng: () => 0.5 });
  kings.forcedMutantEvent = 'kings';
  prepareRound(kings);
  prepareRound(kings);
  const k3 = prepareRound(kings);
  assert.equal(k3.event, 'kings');
  assert.equal(kings.player.energy, ULT_COST);
  assert.equal(kings.enemy.energy, ULT_COST);
  // 双方满能量：下一回合敌方先读条，玩家可在本回合立刻放大招抢手
  const k4 = prepareRound(kings);
  assert.equal(k4.kind, 'enemyUlt');

  // 第 3 回合恰好是敌方大招时事件顺延到下一个普通回合
  const delayed = createBattleState({ playerId: 'laowu', enemyId: 'jimi', mode: 'mutant', rng: () => 0.5 });
  delayed.forcedMutantEvent = 'kings';
  prepareRound(delayed);
  prepareRound(delayed);
  delayed.enemy.energy = ULT_COST;
  const d3 = prepareRound(delayed);
  assert.equal(d3.kind, 'enemyUlt');
  assert.equal(delayed.mutantEventDone, false);
  resolveRound(delayed, delayed.enemy.cat.ultCounter);
  const d4 = prepareRound(delayed);
  assert.equal(d4.kind, 'normal');
  assert.equal(d4.event, 'kings');
});

check('残血贴脸三连：低于 30% 触发一次；三连全中 16 伤害 +18 能量；失败受 6 伤害', () => {
  const seq = makeTripleSequence(() => 0.2);
  assert.deepEqual([...seq].sort(), ['hiss', 'roar', 'sass']);

  const state = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
  state.enemy.hp = 30;
  setRound(state, 'sass');
  const trigger = resolveRound(state, 'roar', { perfect: false });
  assert.equal(trigger.triggerTriple, true);
  assert.equal(state.tripleUsed, true);
  assert.equal(state.enemy.hp, 18);

  const ok = applyTripleSuccess(state);
  assert.equal(ok.damageToEnemy, 16);
  assert.equal(state.enemy.hp, 2);
  assert.equal(state.tripleDone, true);
  assert.equal(state.triples, 1);
  assert.equal(state.player.energy, 8 + 18);

  const failState = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
  failState.combo = 5;
  const bad = applyTripleFail(failState);
  assert.equal(bad.damageToPlayer, 6);
  assert.equal(failState.player.hp, 94);
  assert.equal(failState.combo, 0);
});

check('结算称号与星级', () => {
  const base = () => {
    const state = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
    state.winner = 'player';
    state.player.hp = 80;
    return state;
  };
  let s = base();
  s.perfects = 6;
  assert.equal(computeResult(s, 12).badge, '吴门宗师');
  assert.equal(computeResult(s, 12).stars, 3);

  s = base();
  s.tripleDone = true;
  s.perfects = 2;
  s.player.hp = 30;
  assert.equal(computeResult(s, 12).badge, '贴脸三连王');
  assert.equal(computeResult(s, 12).stars, 1);

  s = base();
  s.perfects = 3;
  s.ultsUsed = 1;
  assert.equal(computeResult(s, 12).badge, '完美拆招王');

  s = base();
  assert.equal(computeResult(s, 12).badge, '巷口话事猫');
  assert.equal(computeResult(s, 12).stars, 2);

  const lose = createBattleState({ playerId: 'laowu', enemyId: 'jimi' });
  lose.winner = 'enemy';
  assert.equal(computeResult(lose, 20).badge, '铁头娃');
  assert.equal(computeResult(lose, 20).stars, 1);
  assert.equal(computeResult(lose, 5).badge, '下把吴回来');
  lose.perfects = 3;
  assert.equal(computeResult(lose, 5).badge, '哈气大师');
  lose.perfects = 0;
  lose.ultsUsed = 1;
  assert.equal(computeResult(lose, 5).badge, '炸毛终结者');
});

check('对手随机：永远不与玩家同猫，换一只时排除当前对手', () => {
  for (let i = 0; i < 30; i += 1) {
    const enemy = randomOtherCat('laowu');
    assert.notEqual(enemy, 'laowu');
    assert.ok(CAT_MAP[enemy]);
  }
  const changed = randomOtherCat('laowu', 'jimi');
  assert.notEqual(changed, 'laowu');
  assert.notEqual(changed, 'jimi');
});

check('场景随机：4 个场景，可排除上一局场景，rng 边界安全', () => {
  const first = pickArena(() => 0, null);
  const second = pickArena(() => 0, first.id);
  assert.ok(first.id && first.name && first.src);
  assert.notEqual(second.id, first.id);
  assert.notEqual(pickArena(() => 0.999, first.id).id, first.id);
  assert.equal(new Set([0, 0.26, 0.51, 0.76].map((v) => pickArena(() => v, null).id)).size, 4);
});

/* ==========================================================================
   2. Browser integration
   ========================================================================== */

if (pureFailed > 0) {
  console.error(`\nPURE RULES FAILED (${pureFailed})`);
  process.exit(1);
}

const t = await launchTestSite({ name: 'wuyiba' });
let browserCode = 0;

const COUNTER = { roar: 'hiss', sass: 'roar', hiss: 'sass' };
const MOVE_BY_LABEL = (label) => {
  if (label.includes('老吴')) return 'roar';
  if (label.includes('内个')) return 'sass';
  if (label.includes('哈')) return 'hiss';
  return 'dodge';
};

async function gotoWuyiba(wait = 650) {
  await t.goto('game/wuyiba', wait);
  await t.waitFor(`Boolean(document.querySelector('.mod-wuyiba-root'))`, 8000);
  await sleep(220);
}

async function battleState() {
  return t.js(`(() => {
    const root = document.querySelector('.mod-wuyiba-root');
    const bubble = document.querySelector('[data-enemy-bubble]');
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right) }; };
    const actions = [...document.querySelectorAll('.mod-wuyiba-action')];
    const result = document.querySelector('[data-result]');
    return {
      phase: root?.dataset.phase,
      mode: root?.dataset.mode,
      resultOpen: Boolean(result && !result.hidden),
      resultPose: root?.dataset.phase === 'result' && Boolean(result && result.hidden),
      pState: document.querySelector('[data-cat-rig="player"]')?.dataset.wystate || '',
      eState: document.querySelector('[data-cat-rig="enemy"]')?.dataset.wystate || '',
      text: document.querySelector('[data-enemy-text]')?.textContent || '',
      tag: document.querySelector('[data-enemy-tag]')?.textContent || '',
      bubbleClasses: bubble?.className || '',
      disabled: actions[0]?.disabled,
      ultVisible: !document.querySelector('[data-ult]')?.hidden,
      ultDisabled: Boolean(document.querySelector('[data-ult]')?.disabled),
      dodgeCooling: Boolean(document.querySelector('[data-move="dodge"]')?.classList.contains('is-cooling')),
      hpP: document.querySelector('[data-p-hp-text]')?.textContent || '',
      hpE: document.querySelector('[data-e-hp-text]')?.textContent || '',
      energyP: document.querySelector('[data-p-energy-text]')?.textContent || '',
      comboPips: [...document.querySelectorAll('[data-combo-pips] i')].filter(x => x.classList.contains('is-on')).length,
      round: document.querySelector('[data-round-label]')?.textContent || '',
      callout: document.querySelector('[data-callout]')?.textContent || '',
      banner: document.querySelector('[data-banner]')?.hidden ? '' : document.querySelector('[data-banner]')?.textContent || '',
      timer: document.querySelector('[data-timer-text]')?.textContent || '',
      pName: document.querySelector('[data-p-name]')?.textContent || '',
      eName: document.querySelector('[data-e-name]')?.textContent || '',
      vw: innerWidth, vh: innerHeight,
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      cab: rect(document.querySelector('.mod-wuyiba-cabinet')),
      stage: rect(document.querySelector('.mod-wuyiba-stage')),
      dock: rect(document.querySelector('.mod-wuyiba-dock')),
      bubble: rect(bubble),
      timerRect: rect(document.querySelector('[data-timer]')),
      actions: actions.map((a) => ({ ...rect(a), disabled: a.disabled })),
      startRect: rect(document.querySelector('[data-start]')),
      resultInner: rect(document.querySelector('.mod-wuyiba-result__inner')),
      againRect: rect(document.querySelector('[data-again]')),
      changeRect: rect(document.querySelector('[data-change]'))
    };
  })()`);
}

async function swipeUp(x, yStart, yEnd, steps = 6) {
  await t.touch('touchStart', [{ x, y: yStart }]);
  for (let i = 1; i <= steps; i += 1) {
    await sleep(18);
    await t.touch('touchMove', [{ x, y: Math.round(yStart + ((yEnd - yStart) * i) / steps) }]);
  }
  await sleep(30);
  await t.touch('touchEnd', []);
  await sleep(350);
}

function pickMove(s) {
  if (s.bubbleClasses.includes('is-ult')) {
    const label = s.tag.match(/【(.+?)】/)?.[1] || '';
    return MOVE_BY_LABEL(label);
  }
  if (s.tag.includes('贴脸三连')) {
    const label = s.text.match(/按出「(.+?)」/)?.[1] || '';
    return MOVE_BY_LABEL(label);
  }
  if (s.text.includes('老吴')) return COUNTER.roar;
  if (s.text.includes('内个')) return COUNTER.sass;
  if (s.text.includes('哈')) return COUNTER.hiss;
  return 'roar';
}

try {
  /* ---------- 2.1 desktop select scene ---------- */
  t.setViewport(1280, 960, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(false);
  await gotoWuyiba(800);
  const selectInfo = await t.js(`(() => {
    const cards = [...document.querySelectorAll('.mod-wuyiba-cat-card')];
    return {
      cards: cards.length,
      selected: cards.filter(c => c.getAttribute('aria-pressed') === 'true').map(c => c.dataset.cat),
      pickName: document.querySelector('[data-pick-name]').textContent,
      oppName: document.querySelector('[data-opp-name]').textContent,
      start: document.querySelector('[data-start]').textContent.replace(/\\s+/g, ' ').trim(),
      title: document.querySelector('.detail-title')?.textContent.trim() || document.title,
      records: [...document.querySelectorAll('.mod-wuyiba-record b')].map(x => x.textContent),
      mode: document.querySelector('.mod-wuyiba-root').dataset.mode,
      catGridOverflow: (() => { const r = document.querySelector('[data-cat-grid]').getBoundingClientRect(); const s = document.querySelector('.mod-wuyiba-stage').getBoundingClientRect(); return r.bottom - s.bottom; })()
    };
  })()`);
  t.check('1280 选猫：6 张猫卡、默认老吴、对手不同猫、记录初始为 —/×0/0',
    selectInfo.cards === 6 && JSON.stringify(selectInfo.selected) === JSON.stringify(['laowu'])
    && selectInfo.pickName === '老吴' && !selectInfo.oppName.includes('老吴')
    && selectInfo.records.join('|') === '—|×0|0' && selectInfo.mode === 'classic'
    && selectInfo.start.includes('就选它，开吴'),
    JSON.stringify(selectInfo));

  // select 基米 -> persist & opponent reroll
  await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="jimi"]').click(); true`);
  await sleep(160);
  const picked = await t.js(`(() => ({
    pickName: document.querySelector('[data-pick-name]').textContent,
    pressed: [...document.querySelectorAll('.mod-wuyiba-cat-card')].filter(c => c.getAttribute('aria-pressed') === 'true').map(c => c.dataset.cat),
    oppName: document.querySelector('[data-opp-name]').textContent,
    saved: localStorage.getItem('mod-wuyiba-cat-v1')
  }))()`);
  t.check('选猫：点基米后详情与选中态同步、对手不会是基米、写入本地存档',
    picked.pickName === '基米' && JSON.stringify(picked.pressed) === JSON.stringify(['jimi'])
    && !picked.oppName.includes('基米') && String(picked.saved).includes('jimi'),
    JSON.stringify(picked));

  const oppBefore = picked.oppName;
  await t.js(`document.querySelector('[data-swap-opp]').click(); true`);
  await sleep(140);
  const oppAfter = await t.js(`document.querySelector('[data-opp-name]').textContent`);
  t.check('换一只：对手变化且仍不等于当前猫', oppAfter !== oppBefore && !oppAfter.includes('基米'), JSON.stringify({ oppBefore, oppAfter }));

  // back to 老吴 for battle
  await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="laowu"]').click(); true`);
  await sleep(120);

  // static background / high contrast must not restyle module surfaces
  const surfaceBefore = await t.js(`getComputedStyle(document.querySelector('[data-start]')).backgroundImage + '|' + getComputedStyle(document.querySelector('.mod-wuyiba-action')).borderColor`);
  await t.js(`document.documentElement.dataset.contrast = 'high'; true`);
  await sleep(220);
  const surfaceAfter = await t.js(`getComputedStyle(document.querySelector('[data-start]')).backgroundImage + '|' + getComputedStyle(document.querySelector('.mod-wuyiba-action')).borderColor`);
  t.check('静态背景 / high 标记不改模块按钮渐变与动作键本体配色', surfaceBefore === surfaceAfter, JSON.stringify({ surfaceBefore, surfaceAfter }));
  await t.js(`delete document.documentElement.dataset.contrast; true`);

  /* ---------- 2.1b round 2: arena / VS intro / audio / ult cinematic ---------- */
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await sleep(160);
  const introA = await t.js(`(() => {
    const vs = document.querySelector('[data-vs]');
    return {
      battleOpen: !document.querySelector('[data-scene="battle"]').hidden,
      vsShown: !!vs && vs.classList.contains('is-show') && !vs.hidden,
      vsText: vs?.textContent || '',
      vsArena: vs?.querySelector('[data-vs-arena]')?.textContent || '',
      pRig: document.querySelector('[data-cat-rig="player"]')?.dataset.cat || '',
      eRig: document.querySelector('[data-cat-rig="enemy"]')?.dataset.cat || '',
      pEntry: document.querySelector('[data-cat-rig="player"]')?.dataset.entry || '',
      eEntry: document.querySelector('[data-cat-rig="enemy"]')?.dataset.entry || ''
    };
  })()`);
  t.check('匹配成功大屏：选猫开始后进入战斗场景并盖出 MATCH FOUND / 匹配成功、双方猫与场景名',
    introA.battleOpen && introA.vsShown && introA.vsText.includes('匹配成功')
    && introA.vsArena.length > 1 && introA.pRig === 'laowu' && introA.eRig.length > 1,
    JSON.stringify(introA));

  await sleep(830);
  const introB = await t.js(`(() => {
    const p = document.querySelector('[data-cat-rig="player"]');
    const e = document.querySelector('[data-cat-rig="enemy"]');
    const vs = document.querySelector('[data-vs]');
    return {
      vsOutro: vs?.classList.contains('is-outro') || vs?.classList.contains('is-show') === false,
      pEntering: p?.classList.contains('is-entering') || false,
      eEntering: e?.classList.contains('is-entering') || false,
      pVariant: p?.dataset.variant || '',
      eVariant: e?.dataset.variant || '',
      pImg: document.querySelector('[data-cat-rig="player"] img.is-on')?.getAttribute('src') || '',
      eImg: document.querySelector('[data-cat-rig="enemy"] img.is-on')?.getAttribute('src') || '',
      pState: p?.dataset.wystate || '',
      eState: e?.dataset.wystate || '',
      arena: document.querySelector('[data-arena-img]')?.getAttribute('src') || ''
    };
  })()`);
  t.check('进场：VS 退场让出画面，双方静态双帧跑入（entry_run）且立绘与场景图就位',
    introB.vsOutro && introB.pEntering && introB.eEntering && introB.pState === 'entry_run' && introB.eState === 'entry_run'
    && introB.pImg.includes('assets/wuyiba/static/laowu/entry_run.webp')
    && /assets\/wuyiba\/static\/[a-z]+\/entry_run\.webp/.test(introB.eImg) && /assets\/wuyiba\/arenas\/[a-z-]+\.webp/.test(introB.arena),
    JSON.stringify(introB));

  await t.waitFor(`document.querySelector('.mod-wuyiba-root').dataset.phase === 'battle' && !document.querySelector('.mod-wuyiba-action').disabled`, 5000);
  await sleep(220);
  const soundLoad = await t.js(`(() => ({
    wavs: performance.getEntriesByType('resource').filter(e => e.name.includes('/assets/wuyiba/audio/') && e.name.endsWith('.wav'))
      .map(e => ({ name: e.name.split('/').pop(), ok: !e.responseStatus || e.responseStatus === 200 }))
  }))()`);
  t.check('猫叫语音：15 段真实猫叫 WAV（6 只招呼 + 招式 / 受击 / 大招 / 胜利 / 失落 / 走位 / 咀嚼）全部请求成功，旧 greet.wav 不再请求',
    soundLoad.wavs.length === 15 && soundLoad.wavs.every((w) => w.ok)
    && soundLoad.wavs.some((w) => w.name === 'greet-laowu.wav') && soundLoad.wavs.some((w) => w.name === 'chew.wav')
    && !soundLoad.wavs.some((w) => w.name === 'greet.wav'),
    JSON.stringify(soundLoad));

  // round 3: reworked round badge + layered acting rig scaffolding
  const round3 = await t.js(`(() => {
    const badge = document.querySelector('.mod-wuyiba-round');
    const pRig = document.querySelector('[data-cat-rig="player"]');
    const body = pRig?.querySelector('[data-cat-body="player"]');
    return {
      hasEm: badge?.querySelector('b em')?.textContent || '',
      hasStrong: badge?.querySelector('b strong')?.textContent || '',
      sub: badge?.querySelector('span')?.textContent || '',
      labelText: document.querySelector('[data-round-label]')?.textContent || '',
      baseSrc: pRig?.querySelector('img.is-on')?.getAttribute('src') || '',
      layers: pRig?.querySelectorAll('.mod-wuyiba-catstatic__img').length || 0,
      state: pRig?.dataset.wystate || '',
      face: pRig?.style.getPropertyValue('--face').trim() || '',
      enemyState: document.querySelector('[data-cat-rig="enemy"]')?.dataset.wystate || '',
      enemySrc: document.querySelector('[data-cat-rig="enemy"] img.is-on')?.getAttribute('src') || '',
      enemyFace: document.querySelector('[data-cat-rig="enemy"]')?.style.getPropertyValue('--face').trim() || '',
      oldParts: ['__actor', '__maw', '__gum', '__breath', '__ears']
        .filter((n) => pRig?.querySelector('.mod-wuyiba-catrig' + n)).length
    };
  })()`);
  t.check('回合徽章重构：ROUND 眉题 + 数字主字 + 副标；静态双层切图就位，朝向正确（玩家镜像朝右、对手朝左），对手回合开始同步亮招',
    round3.hasEm === 'ROUND' && round3.hasStrong === '1' && round3.sub.length > 3 && round3.labelText === 'ROUND 1'
    && round3.baseSrc.includes('assets/wuyiba/static/laowu/')
    && round3.layers === 2 && round3.oldParts === 0
    && round3.face === '-1' && round3.enemyFace === '1'
    && ['laowu', 'neige', 'ha', 'dodge_jump', 'dodge_land'].includes(round3.enemyState)
    && /assets\/wuyiba\/static\/[a-z]+\//.test(round3.enemySrc),
    JSON.stringify(round3));

  // cast ult with laowu by countering telegraphs until full energy
  let ultSeen = false;
  let ultDiag = null;
  for (let i = 0; i < 320 && !ultSeen; i += 1) {
    await sleep(110);
    const st = await battleState();
    ultDiag = { i, phase: st.phase, disabled: st.disabled, ultVisible: st.ultVisible, ultDisabled: st.ultDisabled, energy: st.energyP, round: st.round, tag: st.tag, text: st.text, resultOpen: st.resultOpen };
    if (st.resultOpen) break;
    if (st.phase !== 'battle' || st.disabled) continue;
    if (st.ultVisible && !st.ultDisabled && st.phase === 'battle'
      && !st.bubbleClasses.includes('is-feint') && !st.tag.includes('贴脸三连') && !st.text.includes('？？？')) {
      ultSeen = true;
      break;
    }
    if (st.tag.includes('贴脸三连') || st.text.includes('？？？') || st.bubbleClasses.includes('is-feint')) continue;
    if (!/老吴|内个|哈/.test(st.text)) continue;
    // 先用走位攒能量，避免把对手提前打死而来不及测大招分镜。
    const move = (!st.bubbleClasses.includes('is-ult') && !st.dodgeCooling) ? 'dodge' : pickMove(st);
    await t.js(`document.querySelector('[data-move="${move}"]').click(); true`);
    await sleep(700);
  }
  if (ultSeen) {
    await t.js(`document.querySelector('[data-ult]').click(); true`);
    await sleep(360);
    const ultInfo = await t.js(`(() => {
      const fx = document.querySelector('[data-ultfx]');
      const target = fx?.querySelector('[data-ultfx-target]');
      return {
        shown: !!fx && fx.classList.contains('is-show') && !fx.hidden,
        cat: fx?.dataset.cat || '',
        name: fx?.querySelector('[data-ultfx-name]')?.textContent || '',
        sub: fx?.querySelector('[data-ultfx-sub]')?.textContent || '',
        hits: fx?.querySelectorAll('.mod-wuyiba-ultfx__hit').length || 0,
        targetImg: target?.getAttribute('src') || '',
        targetShown: !!target
      };
    })()`);
    t.check('大招分镜：全屏分镜（猫立绘 / 招式名 / 副标 / 敌方受击目标 / 按猫生成多段命中特效）出现',
      ultInfo.shown && ultInfo.cat === 'laowu' && ultInfo.name.length >= 2 && ultInfo.sub.includes('炸毛大招')
      && ultInfo.hits >= 4 && ultInfo.targetShown && ultInfo.targetImg.includes('assets/wuyiba/static/'),
      JSON.stringify(ultInfo));
    await sleep(2600);
  } else {
    t.check('大招分镜：自动攒满能量并释放', false, JSON.stringify(ultDiag));
  }
  await gotoWuyiba(700);
  t.setReducedMotion(false);
  await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="laowu"]').click(); true`);
  await sleep(120);

  /* ---------- 2.2 mode switch confirm / pause ---------- */
  await t.setReducedMotion(true);
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await t.waitFor(`document.querySelector('.mod-wuyiba-root').dataset.phase === 'battle' && !document.querySelector('.mod-wuyiba-action').disabled`, 5000);
  const b0 = await battleState();
  t.check('开局（减弱动效）：跳过倒计时直接进入 ROUND 1，出招键可用，显示双方猫名',
    b0.phase === 'battle' && b0.round === 'ROUND 1' && !b0.disabled && b0.pName.includes('老吴') && b0.eName.length > 3,
    JSON.stringify({ phase: b0.phase, round: b0.round, pName: b0.pName, eName: b0.eName }));

  // reduced motion must still keep core cat acting readable
  const reducedMove = pickMove(b0);
  await t.js(`document.querySelector('[data-move="${reducedMove}"]').click(); true`);
  await sleep(220);
  const reducedAct = await t.js(`(() => {
    const rig = document.querySelector('[data-cat-rig="player"]');
    const stage = rig?.querySelector('.mod-wuyiba-catstatic');
    const active = rig?.querySelector('img.is-on');
    return {
      state: rig?.dataset.wystate || '',
      src: active?.getAttribute('src') || '',
      layers: rig?.querySelectorAll('.mod-wuyiba-catstatic__img').length || 0,
      anim: stage ? getComputedStyle(stage).animationName : '',
      dur: stage ? parseFloat(getComputedStyle(stage).animationDuration) || 0 : 0
    };
  })()`);
  const expectedReducedState = { roar: 'laowu', sass: 'neige', hiss: 'ha', dodge: 'dodge_jump' }[reducedMove];
  t.check('减弱动效：静态图仍切到对应招式动作（不播 CSS 动画，靠换图可读）',
    reducedAct.layers === 2 && reducedAct.state === expectedReducedState
    && reducedAct.src.includes(`assets/wuyiba/static/laowu/${expectedReducedState}.webp`)
    && reducedAct.anim === 'none',
    JSON.stringify({ reducedMove, expectedReducedState, ...reducedAct }));
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 4000);

  // mode switch while in progress opens confirm; cancel keeps battle
  await t.js(`document.querySelector('[data-mode-btn="mutant"]').click(); true`);
  await sleep(220);
  const modalInfo = await t.js(`(() => ({
    open: !document.querySelector('[data-mode-modal]').hidden,
    copy: document.querySelector('[data-mode-modal] [data-modal-copy]').textContent,
    focus: document.activeElement?.className || '',
    phase: document.querySelector('.mod-wuyiba-root').dataset.phase
  }))()`);
  const modalTimerBefore = await t.js(`document.querySelector('[data-timer-text]').textContent`);
  await sleep(700);
  const modalTimerAfter = await t.js(`document.querySelector('[data-timer-text]').textContent`);
  t.check('对局中切换模式：先弹确认框、焦点落在取消、倒计时暂停',
    modalInfo.open && modalInfo.copy.includes('异变') && modalInfo.copy.includes('结束本局')
    && modalInfo.focus.includes('mod-wuyiba-modal__cancel') && modalInfo.phase === 'battle'
    && modalTimerBefore === modalTimerAfter,
    JSON.stringify({ modalInfo, modalTimerBefore, modalTimerAfter }));

  await t.js(`document.querySelector('.mod-wuyiba-modal__cancel').click(); true`);
  await sleep(220);
  const modalCancel = await t.js(`(() => ({
    hidden: document.querySelector('[data-mode-modal]').hidden,
    mode: document.querySelector('.mod-wuyiba-root').dataset.mode,
    phase: document.querySelector('.mod-wuyiba-root').dataset.phase,
    disabled: document.querySelector('.mod-wuyiba-action').disabled
  }))()`);
  t.check('模式确认取消：保留当前对局并恢复计时 / 出招', modalCancel.hidden && modalCancel.mode === 'classic' && modalCancel.phase === 'battle' && !modalCancel.disabled, JSON.stringify(modalCancel));

  await t.js(`document.querySelector('[data-mode-btn="mutant"]').click(); true`);
  await sleep(220);
  await t.js(`document.querySelector('[data-modal-accept]').click(); true`);
  await sleep(260);
  const modalAccept = await t.js(`(() => ({
    hidden: document.querySelector('[data-mode-modal]').hidden,
    mode: document.querySelector('.mod-wuyiba-root').dataset.mode,
    phase: document.querySelector('.mod-wuyiba-root').dataset.phase,
    battleHidden: document.querySelector('[data-scene="battle"]').hidden,
    selectHidden: document.querySelector('[data-scene="select"]').hidden,
    saved: localStorage.getItem('mod-wuyiba-mode-v1'),
    foot: document.querySelector('[data-foot-note]').textContent
  }))()`);
  t.check('模式确认切换：结束本局回选猫、根节点与存档切到异变、脚注文案更新',
    modalAccept.hidden && modalAccept.mode === 'mutant' && modalAccept.phase === 'select'
    && modalAccept.battleHidden && !modalAccept.selectHidden
    && String(modalAccept.saved).includes('mutant') && modalAccept.foot.includes('异变模式'),
    JSON.stringify(modalAccept));

  // select 页面直接切模式（无需确认）
  await t.js(`document.querySelector('[data-mode-btn="classic"]').click(); true`);
  await sleep(160);
  const directMode = await t.js(`({ mode: document.querySelector('.mod-wuyiba-root').dataset.mode, modal: !document.querySelector('[data-mode-modal]').hidden })`);
  t.check('选猫页直接切回经典：无确认框、立即生效', directMode.mode === 'classic' && !directMode.modal, JSON.stringify(directMode));

  /* ---------- 2.3 app game-switch confirm pauses wuyiba ---------- */
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 5000);
  await t.js(`document.querySelector('a[data-game-switch="snake"]').click(); true`);
  await sleep(220);
  const appConfirmOpen = await t.js(`document.querySelector('#game-switch-confirm').open`);
  const pausedTimer1 = await t.js(`document.querySelector('[data-timer-text]').textContent`);
  await sleep(700);
  const pausedTimer2 = await t.js(`document.querySelector('[data-timer-text]').textContent`);
  t.check('对局中切其他游戏：app 确认框打开且吴一把倒计时暂停（suspend 生效）',
    appConfirmOpen && pausedTimer1 === pausedTimer2,
    JSON.stringify({ appConfirmOpen, pausedTimer1, pausedTimer2 }));
  await t.js(`document.querySelector('[data-game-confirm-cancel]').click(); true`);
  await sleep(420);
  const resumedTimer = await t.js(`document.querySelector('[data-timer-text]').textContent`);
  t.check('取消切游戏后：吴一把对局恢复计时', resumedTimer !== pausedTimer1 || await t.js(`document.querySelector('[data-round-label]').textContent`) !== 'ROUND 1', JSON.stringify({ pausedTimer1, resumedTimer }));

  /* ---------- 2.4 keyboard actions / wrong press / dodge cooldown ---------- */
  await gotoWuyiba(650);
  await t.waitFor(`Boolean(document.querySelector('.mod-wuyiba-root'))`, 8000);
  await t.setReducedMotion(false);
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 9000);
  await sleep(560); // 让可能出现的假动作翻面
  let s = await battleState();
  const beforeHit = { hpE: s.hpE, energyP: s.energyP };
  const counterMove = pickMove(s);
  const beforeE = parseInt(s.hpE, 10);
  await t.js(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '${MOVES[counterMove].keyLabel}', bubbles: true, cancelable: true })); true`);
  await sleep(300);
  s = await battleState();
  const afterE = parseInt(s.hpE, 10);
  t.check('键盘 1–4 拆招：正确克制键造成伤害、获得能量并显示拆招反馈',
    s.callout.length > 0 && afterE < beforeE && s.energyP !== beforeHit.energyP,
    JSON.stringify({ counterMove, beforeHit, hpE: s.hpE, energyP: s.energyP, callout: s.callout }));

  // round 3: the cat actually acts out the countered move (longer choreography + layered parts)
  const act = await t.js(`(() => {
    const rig = document.querySelector('[data-cat-rig="player"]');
    const stage = rig?.querySelector('.mod-wuyiba-catstatic');
    return {
      state: rig?.dataset.wystate || '',
      src: rig?.querySelector('img.is-on')?.getAttribute('src') || '',
      layers: rig?.querySelectorAll('.mod-wuyiba-catstatic__img').length || 0,
      anim: stage ? getComputedStyle(stage).animationName : '',
      dur: stage ? parseFloat(getComputedStyle(stage).animationDuration) || 0 : 0
    };
  })()`);
  const expectedState = { roar: 'laowu', sass: 'neige', hiss: 'ha', dodge: 'dodge_jump' }[counterMove];
  t.check('出招演绎：克制动作即时切到对应静态动作图并播对应位移/发光动画',
    act.layers === 2 && act.state === expectedState
    && act.src.includes(`assets/wuyiba/static/laowu/${expectedState}.webp`)
    && act.anim.includes('wy-static-') && act.dur > 0.3,
    JSON.stringify({ counterMove, expectedState, ...act }));

  // next round: press same move as enemy -> wrong, take damage
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 6000);
  await sleep(560); // 等可能出现的假动作翻面
  const s2 = await battleState();
  const beforeP = parseInt(s2.hpP, 10);
  const sameMove = MOVE_BY_LABEL(s2.text);
  await t.js(`document.querySelector('[data-move="${sameMove}"]').click(); true`);
  await sleep(240);
  const s2After = await battleState();
  t.check('按错招：受到敌方伤害、连击清空、显示受击反馈',
    parseInt(s2After.hpP, 10) < beforeP && s2After.callout.length > 0,
    JSON.stringify({ sameMove, beforeP, hpP: s2After.hpP, callout: s2After.callout }));

  // next round: dodge
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 6000);
  const s3 = await battleState();
  await t.js(`document.querySelector('[data-move="dodge"]').click(); true`);
  await sleep(260);
  const s3After = await battleState();
  const cooling = await t.js(`document.querySelector('[data-move="dodge"]').classList.contains('is-cooling')`);
  t.check('走位：闪避任意普通招、能量 +10 并进入冷却态', s3After.callout.includes('走位闪避') && cooling && s3After.hpP === s3.hpP && s3After.energyP !== s3.energyP,
    JSON.stringify({ callout: s3After.callout, cooling, hpBefore: s3.hpP, hpAfter: s3After.hpP, energy: s3After.energyP }));

  // attempt dodge while cooling -> denied (no new round resolution, bubble remains)
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 6000);
  const s4 = await battleState();
  await t.js(`document.querySelector('[data-move="dodge"]').click(); true`);
  await sleep(240);
  const s4After = await battleState();
  t.check('冷却期间再按走位不生效：回合未结算、气泡保持原样',
    s4After.bubbleClasses.includes('is-perfect') === s4.bubbleClasses.includes('is-perfect') && s4After.round === s4.round && s4After.callout === s4.callout && s4After.disabled === false,
    JSON.stringify({ before: { round: s4.round, callout: s4.callout }, after: { round: s4After.round, callout: s4After.callout, disabled: s4After.disabled } }));

  /* ---------- 2.5 mobile portrait flow (real usable viewport) ---------- */
  for (const [w, h] of [[390, 844], [380, 682], [360, 640], [320, 568]]) {
    t.setViewport(w, h, { mobile: true, touch: true, dpr: 2 });
    await t.setReducedMotion(true);
    await gotoWuyiba(700);
    await t.js(`window.scrollTo(0, 0); true`);
    await sleep(240);
    const sel = await t.js(`(() => {
      const cab = document.querySelector('.mod-wuyiba-cabinet').getBoundingClientRect();
      const stage = document.querySelector('.mod-wuyiba-stage').getBoundingClientRect();
      const layout = document.querySelector('.mod-wuyiba-select-layout');
      const layoutStyle = getComputedStyle(layout);
      const cards = [...document.querySelectorAll('.mod-wuyiba-cat-card')].map(c => {
        const cr = c.getBoundingClientRect();
        const name = c.querySelector('.mod-wuyiba-cat-card__name').getBoundingClientRect();
        const img = c.querySelector('.mod-wuyiba-cat-card__img img').getBoundingClientRect();
        return {
          name: c.querySelector('.mod-wuyiba-cat-card__name')?.textContent.trim() || '',
          cardH: Math.round(cr.height),
          cardScroll: c.scrollHeight - c.clientHeight,
          nameInside: name.height >= 12 && name.top >= cr.top - 0.5 && name.bottom <= cr.bottom + 0.5,
          imgH: Math.round(img.height)
        };
      });
      return {
        scrollW: document.documentElement.scrollWidth,
        docH: document.documentElement.scrollHeight,
        maxScroll: document.documentElement.scrollHeight - innerHeight,
        scrollY: window.scrollY,
        cabH: Math.round(cab.height),
        stageH: Math.round(stage.height),
        layoutOverflowY: layoutStyle.overflowY,
        layoutOverscroll: layoutStyle.overscrollBehaviorY,
        layoutScrollable: layout.scrollHeight > layout.clientHeight + 1 && ['auto', 'scroll'].includes(layoutStyle.overflowY),
        cardH: cards[0]?.cardH || 0,
        cards
      };
    })()`);
    await t.js(`window.scrollTo(0, 0); true`);
    await sleep(80);
    const swipeBefore = await t.js(`window.scrollY`);
    await swipeUp(Math.round(w / 2), Math.round(h * 0.76), Math.round(h * 0.42));
    const swipeAfter = await t.js(`window.scrollY`);
    await t.js(`document.querySelector('[data-start]').scrollIntoView({ block: 'center' }); true`);
    await sleep(140);
    const start = await t.js(`(() => { const r = document.querySelector('[data-start]').getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), visible: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; })()`);
    t.check(`${w}×${h} 选猫：自然流式页面可滚动，触摸上滑生效，6 张猫卡完整无裁切、开吴按钮可滚到`,
      sel.scrollW <= w + 1 && sel.maxScroll > 20 && sel.scrollY === 0
      && swipeAfter > swipeBefore + 20
      && sel.layoutOverflowY === 'visible' && !sel.layoutScrollable && sel.layoutOverscroll !== 'contain'
      && sel.stageH > 300 && sel.cabH >= sel.stageH
      && sel.cardH >= 136 && sel.cards.length === 6
      && sel.cards.every(c => c.cardScroll <= 1 && c.nameInside && c.name.length >= 2 && c.imgH >= 70)
      && start.visible && start.h >= 40 && start.w >= 100,
      JSON.stringify({ ...sel, swipeBefore, swipeAfter, start }));

    await t.js(`document.querySelector('[data-start]').click(); true`);
    await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 5000);
    await sleep(160);
    await t.js(`document.querySelector('.mod-wuyiba-dock').scrollIntoView({ block: 'end' }); true`);
    await sleep(140);
    const bs = await battleState();
    const reach = await t.js(`(() => {
      const stage = document.querySelector('.mod-wuyiba-stage').getBoundingClientRect();
      const dock = document.querySelector('.mod-wuyiba-dock').getBoundingClientRect();
      const actions = [...document.querySelectorAll('.mod-wuyiba-action')];
      return {
        dockVisible: dock.top >= -1 && dock.bottom <= innerHeight + 1,
        actionsVisible: actions.every(a => { const r = a.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth; }),
        actionsInStage: actions.every(a => { const r = a.getBoundingClientRect(); return r.bottom <= stage.bottom + 1 && r.left >= stage.left - 1 && r.right <= stage.right + 1; }),
        stageH: Math.round(stage.height)
      };
    })()`);
    const actionsOk = bs.actions.every((a) => a && a.w >= 96 && a.h >= 42 && a.x >= bs.stage.x - 1 && a.r <= bs.stage.r + 1 && a.b <= bs.stage.b + 1);
    const bubbleOk = bs.bubble && bs.bubble.y >= bs.stage.y && bs.bubble.b <= bs.stage.b && bs.bubble.x >= bs.stage.x - 1 && bs.bubble.r <= bs.stage.r + 1 && bs.timerRect && bs.timerRect.w >= 26;
    t.check(`${w}×${h} 对局：舞台按可用高度自适应且随整页滚动兜底，4 个动作键 ≥96×42 均在舞台内且可滚动到达`,
      bs.scrollW <= w + 1 && reach.stageH >= 460 && bs.dock.b <= bs.stage.b + 1 && actionsOk && bubbleOk
      && reach.dockVisible && reach.actionsVisible && reach.actionsInStage,
      JSON.stringify({ scrollW: bs.scrollW, stage: bs.stage, dock: bs.dock, bubble: bs.bubble, timer: bs.timerRect, actions: bs.actions, reach }));
  }

  // landscape 844x390
  t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await gotoWuyiba(650);
  const landSel = await t.js(`(() => {
    const stage = document.querySelector('.mod-wuyiba-stage').getBoundingClientRect();
    const start = document.querySelector('[data-start]').getBoundingClientRect();
    const cards = [...document.querySelectorAll('.mod-wuyiba-cat-card')];
    const cardOk = cards.every(c => {
      const cr = c.getBoundingClientRect();
      const name = c.querySelector('.mod-wuyiba-cat-card__name').getBoundingClientRect();
      const img = c.querySelector('.mod-wuyiba-cat-card__img img').getBoundingClientRect();
      return name.bottom <= cr.bottom + 1 && name.top >= cr.top && img.bottom <= name.top + 2;
    });
    const cab = document.querySelector('.mod-wuyiba-cabinet').getBoundingClientRect();
    return {
      scrollW: document.documentElement.scrollWidth, vw: innerWidth,
      cabBottom: Math.round(cab.bottom), vh: innerHeight,
      startVisible: start.top >= stage.top - 1 && start.bottom <= stage.bottom + 1 && start.right <= stage.right + 1,
      cardOk
    };
  })()`);
  t.check('844×390 横屏选猫：柜体入屏、猫卡图像与名字不重叠、开吴按钮可见、无横向溢出',
    landSel.scrollW <= 844 && landSel.cabBottom <= 390 + 1 && landSel.startVisible && landSel.cardOk,
    JSON.stringify(landSel));
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 5000);
  await sleep(160);
  const landBattle = await battleState();
  const landActionsOk = landBattle.actions.every((a) => a && a.h >= 36 && a.w >= 120 && a.x >= landBattle.stage.x - 1 && a.r <= landBattle.stage.r + 1 && a.b <= landBattle.stage.b + 1);
  t.check('844×390 横屏对局：4 键单排可用、柜体与工具坞入屏、无横向溢出',
    landBattle.scrollW <= 844 && landBattle.cab.b <= 390 + 1 && landBattle.dock.b <= landBattle.stage.b + 1 && landActionsOk,
    JSON.stringify({ cab: landBattle.cab, stage: landBattle.stage, dock: landBattle.dock, actions: landBattle.actions }));

  /* ---------- 2.6 end-to-end win + records + replay + cleanup ---------- */
  t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.js(`localStorage.removeItem('mod-wuyiba-records-v1'); localStorage.removeItem('mod-wuyiba-mode-v1'); true`);
  await gotoWuyiba(700);
  await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="orion"]').click(); true`);
  await sleep(100);
  const chosenOpp = await t.js(`document.querySelector('[data-opp-name]').textContent`);
  await t.js(`document.querySelector('[data-start]').click(); true`);
  let won = false;
  let lastState = null;
  let poseSeen = null;
  for (let i = 0; i < 140; i += 1) {
    await sleep(150);
    const st = await battleState();
    lastState = st;
    if (st.resultPose && !poseSeen) poseSeen = { pState: st.pState, eState: st.eState };
    if (st.resultOpen) { won = true; break; }
    if (st.phase !== 'battle') continue;
    if (st.disabled) continue;
    if (st.tag.includes('贴脸三连')) {
      const move = pickMove(st);
      await t.js(`document.querySelector('[data-move="${move}"]').click(); true`);
      await sleep(140);
      continue;
    }
    if (st.ultVisible) {
      if (!st.ultDisabled) {
        await t.js(`document.querySelector('[data-ult]').click(); true`);
        await sleep(1300);
      }
      continue;
    }
    if (st.bubbleClasses.includes('is-feint')) continue;
    if (st.text.includes('？？？')) continue;
    const move = pickMove(st);
    await t.js(`document.querySelector('[data-move="${move}"]').click(); true`);
    await sleep(140);
  }
  t.check('390 手机端自动对局可完整打到结算（选奥利奥，含克制 / 走位 / 大招 / 三连处理）', won, JSON.stringify(lastState && { phase: lastState.phase, round: lastState.round, hpP: lastState.hpP, hpE: lastState.hpE, callout: lastState.callout }));
  if (won) {
    t.check('终局演出：结算弹窗弹出前先展示猫咪的胜利 / 失败静态动作',
      Boolean(poseSeen) && ((poseSeen.pState === 'win' && poseSeen.eState === 'lose') || (poseSeen.pState === 'lose' && poseSeen.eState === 'win')),
      JSON.stringify(poseSeen));
    const result = await t.js(`(() => {
      const innerEl = document.querySelector('.mod-wuyiba-result__inner');
      const inner = innerEl.getBoundingClientRect();
      const stage = document.querySelector('.mod-wuyiba-stage').getBoundingClientRect();
      const root = document.querySelector('.mod-wuyiba-root');
      const scrollEl = document.querySelector('.mod-wuyiba-result__scroll');
      return {
        eyebrow: document.querySelector('[data-result-eyebrow]').textContent,
        title: document.querySelector('[data-result-title]').textContent,
        quote: document.querySelector('[data-result-quote]').textContent,
        stars: document.querySelector('[data-result-stars]').textContent,
        stats: [...document.querySelectorAll('.mod-wuyiba-result__stats dd')].map(x => x.textContent),
        last: document.querySelector('[data-result-last]').textContent,
        records: [...document.querySelectorAll('.mod-wuyiba-record b')].map(x => x.textContent),
        stored: JSON.parse(localStorage.getItem('mod-wuyiba-records-v1') || 'null'),
        innerOverflowY: getComputedStyle(innerEl).overflowY,
        innerScrollable: innerEl.scrollHeight > innerEl.clientHeight + 1 && ['auto', 'scroll'].includes(getComputedStyle(innerEl).overflowY),
        outerOverflowY: scrollEl ? getComputedStyle(scrollEl).overflowY : '',
        scrollbarFlash: ['auto', 'scroll'].includes(getComputedStyle(innerEl).overflowX) || ['auto', 'scroll'].includes(getComputedStyle(innerEl).overflowY),
        again: (() => { const r = document.querySelector('[data-again]').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom) }; })(),
        change: (() => { const r = document.querySelector('[data-change]').getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom) }; })(),
        innerOk: inner.top >= stage.top - 1 && inner.bottom <= stage.bottom + 1 && inner.left >= stage.left - 1 && inner.right <= stage.right + 1,
        overflowX: document.documentElement.scrollWidth - innerWidth
      };
    })()`);
    t.check('胜利结算：吴一把标题 / 称号 / 1–3 星 / 四项数据 / 精彩回放齐全',
      result.eyebrow.includes('VICTORY') && result.title.includes('吴一把')
      && result.quote.includes('称号：') && /★+☆*/.test(result.stars)
      && result.stats.length === 4 && result.stats[0].endsWith('s') && result.last.includes('精彩回放'),
      JSON.stringify(result));
    t.check('本地记录：胜场 / 最快获胜 / 最高连击写入 classic 并同步顶栏，按钮可见且不溢出',
      result.records[2] === '1' && result.records[0] !== '—' && result.records[1].startsWith('×')
      && result.stored?.classic?.wins === 1 && result.stored.classic.bestTime > 0 && result.stored.classic.maxCombo >= 1
      && result.innerOk && result.again.w >= 100 && result.again.h >= 40 && result.change.w >= 100
      && result.overflowX <= 0,
      JSON.stringify(result));
    t.check('结算弹窗不再出现内部滚动条：内面板 overflow 裁切、滚动交给外层容器',
      result.innerOverflowY === 'clip' && !result.innerScrollable && result.outerOverflowY === 'auto' && !result.scrollbarFlash,
      JSON.stringify({ innerOverflowY: result.innerOverflowY, outerOverflowY: result.outerOverflowY, innerScrollable: result.innerScrollable, scrollbarFlash: result.scrollbarFlash }));

    // 再吴一把：同猫同对手重开
    const nameBefore = await t.js(`document.querySelector('[data-p-name]').textContent + '|' + document.querySelector('[data-e-name]').textContent`);
    await t.js(`document.querySelector('[data-again]').click(); true`);
    await sleep(260);
    const replay = await battleState();
    t.check('再吴一把：结算层关闭、同猫同对手重新开局且记录保留',
      !replay.resultOpen && replay.phase === 'battle' && replay.round === 'ROUND 1'
      && replay.pName.includes('奥利奥') && `${replay.pName}|${replay.eName}` === nameBefore
      && replay.energyP === '0%',
      JSON.stringify({ phase: replay.phase, round: replay.round, pName: replay.pName, eName: replay.eName, nameBefore, energyP: replay.energyP }));

    // exit via mode confirm accept -> back to select (tests leave-current-match path)
    await t.js(`document.querySelector('[data-mode-btn="mutant"]').click(); true`);
    await sleep(180);
    await t.js(`document.querySelector('[data-modal-accept]').click(); true`);
    await sleep(260);
    const backSel = await t.js(`(() => ({
      phase: document.querySelector('.mod-wuyiba-root').dataset.phase,
      selectHidden: document.querySelector('[data-scene="select"]').hidden,
      resultHidden: document.querySelector('[data-result]').hidden,
      mode: document.querySelector('.mod-wuyiba-root').dataset.mode,
      pickName: document.querySelector('[data-pick-name]').textContent
    }))()`);
    t.check('对局中确认切异变：回到选猫（保留所选猫）、结算层隐藏、模式生效', backSel.phase === 'select' && !backSel.selectHidden && backSel.resultHidden && backSel.mode === 'mutant' && backSel.pickName === '奥利奥', JSON.stringify(backSel));
  }

  /* ---------- 2.7 route cleanup ---------- */
  await gotoWuyiba(600);
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action').disabled`, 5000);
  await t.js(`location.hash = '#about'; true`);
  await sleep(600);
  const cleanup = await t.js(`(() => ({
    hash: location.hash,
    mounts: document.querySelectorAll('.mod-wuyiba-root').length,
    modals: document.querySelectorAll('.mod-wuyiba-modal:not([hidden])').length,
    styleLinks: document.querySelectorAll('link[data-module-style="modules/games/wuyiba.css"]').length
  }))()`);
  t.check('路由离开清理：吴一把 DOM 与确认弹窗全部移除，无残留', cleanup.hash === '#about' && cleanup.mounts === 0 && cleanup.modals === 0, JSON.stringify(cleanup));

  await gotoWuyiba(650);
  const reenter = await t.js(`(() => ({
    mode: document.querySelector('.mod-wuyiba-root').dataset.mode,
    pickName: document.querySelector('[data-pick-name]').textContent,
    cards: document.querySelectorAll('.mod-wuyiba-cat-card').length,
    opp: document.querySelector('[data-opp-name]').textContent
  }))()`);
  t.check('重新进入：模式 / 选猫从本地存档恢复，模块不重复挂载',
    reenter.mode === 'mutant' && reenter.pickName === '奥利奥' && reenter.cards === 6 && !reenter.opp.includes('奥利奥'),
    JSON.stringify(reenter));

  t.check('浏览器端无控制台 / 运行时错误', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  browserCode = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  browserCode = t.finish();
} finally {
  await t.close();
}

console.log(`PURE ${purePassed} passed, ${pureFailed} failed`);
process.exit((pureFailed || browserCode) ? 1 : 0);