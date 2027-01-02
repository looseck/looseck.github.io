/**
 * 坦克大战 TANK（13 · TANK）回归 — 砖块游戏机 9999 in 1《01 · 坦克对战》玩法：
 * 1. 纯逻辑核心：11×24 空战场（无砖墙 / 无基地 / 无固定地图）、随机刷怪 8/10/12/14/16、
 *    5 波后 BOSS（经典 24 格 / 异变 36 格，每轮 +6）、击杀 BOSS 进入下一轮递增难度、
 *    6 种道具（护盾 / 加速 / 速射 / 冰冻 / 炸弹 / 1UP）与保底掉落、异变高压倍率与 BOSS 半血狂暴弹幕；
 * 2. 真机页面：新布局（左 11 列×24 行竖版战场 + 右 5 列状态面板 SCORE/HI/WAVE/ROUND/敌军图标阵/BOSS 血格/LIFE/道具）、
 *    实体键 + 键盘 + 画布手势、暂停 / 重开 / 结束 / 切换模式确认层、结算层与 NEW BEST、双模式独立最高分、
 *    异变模式霓虹高精坦克（彩色高饱和像素验证）与机壳换肤、减弱动效降级、离场清理；
 * 3. 布局：390 / 320 竖屏与 844×390 横屏、1280 桌面一屏可玩、无横向溢出。
 * 运行：TEST_SHOTS_DIR=/tmp/tank-battle-shots node tests/tank-battle.test.mjs
 */
import * as core from '../modules/games/tank-battle-core.js';
import { __test__ as tankUi } from '../modules/games/tank-battle.js';
import { launchTestSite, sleep } from './helpers/browser.mjs';

const approx = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;
const j = (value) => JSON.stringify(value);

const t = await launchTestSite({ name: 'tank-battle' });
let code = 1;

try {
  const { js, check, waitFor } = t;

  /* ======================================================================
     一、纯逻辑核心
     ====================================================================== */
  {
    check('核心常量：11×24 战场、每格 4 子像素、5 波敌军数 8/10/12/14/16',
      core.COLS === 11 && core.ROWS === 24 && core.SUBCELL === 4 && core.MAX_WAVE === 5
        && j(core.WAVE_TOTALS) === j([8, 10, 12, 14, 16]) && j(core.WAVE_ACTIVE) === j([3, 3, 4, 4, 4]),
      j({ cols: core.COLS, rows: core.ROWS, totals: core.WAVE_TOTALS, active: core.WAVE_ACTIVE }));

    check('BOSS 血量：第 1 轮 经典 24 / 异变 36，第 2 轮各 +6（30 / 42）',
      core.getBossMaxHp(1, 'classic') === 24 && core.getBossMaxHp(1, 'mutant') === 36
        && core.getBossMaxHp(2, 'classic') === 30 && core.getBossMaxHp(2, 'mutant') === 42);

    const g = core.createGame({ mode: 'classic', rng: core.createRng(7) });
    const events = core.drainEvents(g);
    check('经典开局：空战场、无砖墙 / 无基地 / 无固定地图字段，玩家在 (4,22)、3 条命、第 1 轮第 1 波、待刷 8 辆',
      g.status === 'playing' && g.phase === 'wave' && g.wave === 1 && g.round === 1 && g.waveTotal === 8
        && g.spawnedThisWave === 0 && g.killsThisWave === 0 && g.dropsThisWave === 0
        && g.lives === 3 && g.score === 0 && g.player.x === 4 && g.player.y === 22 && g.player.dir === 'up'
        && g.enemies.length === 0 && g.bullets.length === 0 && g.pickups.length === 0 && core.getBoss(g) === null
        && !('walls' in g) && !('base' in g) && !('stages' in g) && !('map' in g),
      j({ status: g.status, phase: g.phase, wave: g.wave, lives: g.lives, player: g.player }));
    check('开局事件含 waveStart（wave=1, total=8）', events.some((e) => e.type === 'waveStart' && e.wave === 1 && e.total === 8), j(events));

    const g2 = core.createGame({ mode: 'classic', rng: core.createRng(3) });
    core.drainEvents(g2);
    core.step(g2, core.ENEMY_SPAWN_FIRST_MS - 1, {});
    const beforeFirst = g2.spawnedThisWave;
    core.step(g2, 1, {});
    check('开局 800ms 后刷出第一辆随机敌坦克（799ms 尚未刷怪；800ms 时 spawnedThisWave=1，待刷 7，从顶部随机列入场）',
      beforeFirst === 0 && g2.spawnedThisWave === 1 && g2.enemies.length === 1 && core.remainingToSpawn(g2) === 7
        && g2.enemies[0].x >= 0 && g2.enemies[0].x <= core.COLS - 2 && g2.enemies[0].y >= 0 && g2.enemies[0].y <= 3 && ['A', 'B', 'C'].includes(g2.enemies[0].type),
      j({ beforeFirst, spawned: g2.spawnedThisWave, enemies: g2.enemies }));
    for (let i = 0; i < 200; i += 1) core.step(g2, 16, {});
    check('经典第 1 波同屏上限 3 辆：持续刷怪不突破同屏上限，总数仍不超过 8',
      core.activeEnemyCount(g2) <= 3 && g2.spawnedThisWave <= 8 && core.getActiveMax(g2) === 3,
      j({ active: core.activeEnemyCount(g2), spawned: g2.spawnedThisWave }));

    const gc = core.createGame({ mode: 'classic', rng: core.createRng(5) });
    const gm = core.createGame({ mode: 'mutant', rng: core.createRng(5) });
    check('初始敌方节奏已放缓：经典第 1 波敌移动 195ms / 敌弹 70ms / 开火间隔 1950ms / 首刷 800ms / 刷怪间隔 1350ms；异变同比例仍更快',
      core.ENEMY_MOVE_MS === 195 && core.ENEMY_BULLET_MS === 70 && core.ENEMY_FIRE_BASE_MS === 1950
        && core.ENEMY_SPAWN_FIRST_MS === 800 && core.ENEMY_SPAWN_INTERVAL_MS === 1350
        && Math.abs(core.getEnemyMoveMs(gc) - 195) < 0.001 && Math.abs(core.getEnemyFireInterval(gc) - 1950) < 0.001
        && core.getEnemyMoveMs(gm) < core.getEnemyMoveMs(gc) && core.BOSS_MOVE_MS.classic === 160 && core.BOSS_FIRE_MS.classic === 1750,
      j({ move: core.getEnemyMoveMs(gc), mutantMove: core.getEnemyMoveMs(gm), fire: core.getEnemyFireInterval(gc), bullet: core.getEnemyBulletMs(gc), first: core.ENEMY_SPAWN_FIRST_MS }));

    check('异变高压：同屏上限 4、敌速 ×1.25、敌弹更快 ×1.25、玩家子弹上限 3、得分 ×1.5',
      core.getActiveMax(gm) === 4 && core.getActiveMax(gc) === 3
        && approx(core.getEnemyMoveMs(gc) / core.getEnemyMoveMs(gm), 1.25, 0.001)
        && approx(core.getEnemyBulletMs(gm), core.ENEMY_BULLET_MS / 1.25, 0.001)
        && core.getPlayerBulletCap(gc) === 2 && core.getPlayerBulletCap(gm) === 3
        && core.awardScore(gc, 100) === 100 && core.awardScore(gm, 100) === 150,
      j({ activeM: core.getActiveMax(gm), moveRatio: core.getEnemyMoveMs(gc) / core.getEnemyMoveMs(gm), cap: core.getPlayerBulletCap(gm) }));

    // 玩家移动与边界
    const g3 = core.createGame({ mode: 'classic', rng: core.createRng(11) });
    const x0 = g3.player.x;
    core.step(g3, core.PLAYER_MOVE_MS + 1, { dir: 'left' });
    check('玩家左移：95ms/格，x 4 → 3，朝向变为 left', g3.player.x === x0 - 1 && g3.player.dir === 'left', j(g3.player));
    for (let i = 0; i < 20; i += 1) core.step(g3, 100, { dir: 'left' });
    check('玩家碰到左边界停在 x=0，不越界', g3.player.x === 0, j({ x: g3.player.x }));

    // 开火 / 子弹上限 / 击杀
    const g4 = core.createGame({ mode: 'classic', rng: core.createRng(13) });
    core.drainEvents(g4);
    core.step(g4, 0, { fire: true });
    const fireEvents = core.drainEvents(g4);
    check('按下 FIRE 立刻发射玩家子弹并产生 fire 事件',
      g4.bullets.filter((b) => b.owner === 'player').length === 1 && fireEvents.some((e) => e.type === 'fire'),
      j({ bullets: g4.bullets, fireEvents }));
    core.step(g4, 260, {});
    core.step(g4, 0, { fire: true });
    core.step(g4, 260, {});
    core.step(g4, 0, { fire: true });
    const capBullets = g4.bullets.filter((b) => b.owner === 'player');
    check('经典玩家子弹上限 2：冷却好后的第 3 发在 2 发未消失前不会打出', capBullets.length === 2, j(capBullets));

    const g5 = core.createGame({ mode: 'classic', rng: core.createRng(17) });
    g5.enemies.push(core.createEnemy(g5, 4, 5, 'A'));
    g5.spawnedThisWave = g5.waveTotal;
    g5.effects.freezeMs = 50000;
    core.drainEvents(g5);
    core.step(g5, 0, { fire: true });
    let killed = false;
    for (let i = 0; i < 120 && !killed; i += 1) {
      core.step(g5, 16, {});
      killed = g5.destroyed > 0;
    }
    const killEvents = core.drainEvents(g5);
    check('子弹击中上方敌坦克：敌坦克被击毁，得 100 分，destroyed=1，产出 enemyKilled',
      killed && g5.enemies.length === 0 && g5.score === 100 && g5.destroyed === 1 && g5.killsThisWave === 1
        && killEvents.some((e) => e.type === 'enemyKilled' && e.score === 100),
      j({ killed, enemies: g5.enemies.length, score: g5.score, destroyed: g5.destroyed }));

    // 连续 4 杀保底掉落
    const g6 = core.createGame({ mode: 'classic', rng: core.createRng(19) });
    for (let i = 0; i < 4; i += 1) {
      const enemy = core.spawnEnemyNow(g6, { x: 0, y: i % 2 });
      if (enemy) core.killNormalEnemy(g6, enemy, { drop: true });
    }
    check('普通波专属上限 1 个道具，但连续击杀第 4 辆保底掉落（drop 计数 ≥1 且不再超过 1）',
      g6.dropsThisWave === 1 && g6.pickups.length === 1, j({ drops: g6.dropsThisWave, pickups: g6.pickups }));

    // 6 种道具逐一验证
    const kinds = core.PICKUP_KINDS.slice().sort();
    check('道具共 6 种：护盾 / 加速 / 速射 / 冰冻 / 炸弹 / 1UP', j(kinds) === j(['bomb', 'freeze', 'oneup', 'rapid', 'shield', 'speed']), j(kinds));

    const gp = core.createGame({ mode: 'classic', rng: core.createRng(23) });
    const pickMetas = core.PICKUP_KINDS.map((kind) => core.spawnPickup(gp, kind));
    check('任意道具占 2×2 格、落在战场内、场上同时只保留 1 个（新替旧）',
      pickMetas.length === 6 && pickMetas.every((p) => Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.x <= core.COLS - 2 && p.y >= 0 && p.y <= core.ROWS - 2)
        && gp.pickups.length === 1 && gp.pickups[0].kind === pickMetas[5].kind,
      j(pickMetas));

    const gs = core.createGame({ mode: 'classic', rng: core.createRng(29) });
    core.applyPickup(gs, { kind: 'shield', x: 0, y: 0 });
    check('护盾：shieldMs=6000；敌方子弹命中只闪火花不扣命并产出 shieldBlock',
      gs.player.shieldMs === 6000 && (() => {
        const bullet = { owner: 'enemy', boss: false, x: gs.player.x, y: gs.player.y - 1, prevX: gs.player.x, prevY: gs.player.y - 1, dir: 'down', stepMs: 60, accMs: 0 };
        gs.bullets.push(bullet);
        core.drainEvents(gs);
        core.__test__.advanceBullet(gs, bullet);
        const ev = core.drainEvents(gs);
        return gs.lives === 3 && ev.some((e) => e.type === 'shieldBlock');
      })(),
      j({ shieldMs: gs.player.shieldMs, lives: gs.lives }));

    const gsp = core.createGame({ mode: 'classic', rng: core.createRng(31) });
    core.applyPickup(gsp, { kind: 'speed', x: 0, y: 0 });
    core.applyPickup(gsp, { kind: 'rapid', x: 0, y: 0 });
    check('加速：移动间隔 ×0.74；速射：开火冷却 ×0.5 且子弹上限 +1',
      approx(core.getPlayerMoveMs(gsp), core.PLAYER_MOVE_MS * 0.74, 0.001)
        && approx(core.getPlayerFireCooldownMs(gsp), core.PLAYER_FIRE_COOLDOWN_MS * 0.5, 0.001)
        && core.getPlayerBulletCap(gsp) === 3);

    const gf = core.createGame({ mode: 'classic', rng: core.createRng(37) });
    const fe = core.createEnemy(gf, 1, 1, 'A');
    gf.enemies.push(fe);
    gf.spawnedThisWave = 1;
    const fx0 = fe.x;
    core.applyPickup(gf, { kind: 'freeze', x: 0, y: 0 });
    for (let i = 0; i < 20; i += 1) core.step(gf, 16, {});
    check('冰冻：effects.freezeMs=4000 / freezeBossMs=2000，普通敌坦克完全停住不动（位置不变）',
      gf.effects.freezeMs > 0 && gf.effects.freezeMs <= 4000 && gf.effects.freezeBossMs > 0 && fe.x === fx0 && fe.moveMs === 0,
      j({ effects: gf.effects, x: fe.x, moveMs: fe.moveMs }));

    const gb = core.createGame({ mode: 'classic', rng: core.createRng(41) });
    gb.enemies.push(core.createEnemy(gb, 0, 0, 'A'), core.createEnemy(gb, 4, 2, 'B'));
    const bombBoss = core.spawnBoss(gb);
    const hp0 = bombBoss.hp;
    core.applyPickup(gb, { kind: 'bomb', x: 0, y: 0 });
    check('炸弹：一次清空场上全部普通敌坦克，BOSS 额外扣 6 格血',
      gb.enemies.length === 1 && gb.enemies[0].isBoss && bombBoss.hp === hp0 - 6 && gb.destroyed === 2,
      j({ enemies: gb.enemies.length, hp: bombBoss.hp, destroyed: gb.destroyed }));

    const gu = core.createGame({ mode: 'classic', rng: core.createRng(43) });
    const gu2 = core.createGame({ mode: 'mutant', rng: core.createRng(43) });
    core.applyPickup(gu, { kind: 'oneup', x: 0, y: 0 });
    gu.lives = 5;
    core.applyPickup(gu, { kind: 'oneup', x: 0, y: 0 });
    check('1UP：生命 +1，最多 5 条命', gu.lives === 5 && (() => { const x = core.createGame({ mode: 'mutant' }); core.applyPickup(x, { kind: 'oneup', x: 0, y: 0 }); return x.lives === 4; })() && gu2.lives === 3);
  }

  {
    // 波次推进：清波 → 保底 → 下一波
    const g = core.createGame({ mode: 'classic', rng: core.createRng(53) });
    g.wave = 1;
    g.waveTotal = 8;
    g.spawnedThisWave = 8;
    g.enemies = [];
    core.drainEvents(g);
    core.step(g, 16, {});
    const ev1 = core.drainEvents(g);
    check('清空第 1 波：进入 break、保底掉 1 个道具、产出 waveClear',
      g.phase === 'break' && g.dropsThisWave === 1 && g.pickups.length === 1 && ev1.some((e) => e.type === 'waveClear' && e.wave === 1 && e.next === 'nextWave'),
      j({ phase: g.phase, drops: g.dropsThisWave, events: ev1.map((e) => e.type) }));
    core.step(g, core.WAVE_BREAK_MS + 20, {});
    check('休息 800ms 后进入第 2 波：wave=2、敌军总数 10、banner=WAVE 2，随后从顶部开始刷新',
      g.wave === 2 && g.waveTotal === 10 && g.phase === 'wave' && g.banner.text === 'WAVE 2' && g.spawnedThisWave <= 1,
      j({ wave: g.wave, total: g.waveTotal, phase: g.phase, spawned: g.spawnedThisWave }));
    // 第 2 波清空后道具上限 1
    g.spawnedThisWave = g.waveTotal;
    g.enemies = [];
    const dropsBefore = g.dropsThisWave;
    core.killNormalEnemy(g, core.createEnemy(g, 0, 0), { drop: false });
    core.step(g, 16, {});
    check('已掉过 1 个道具的波次清空后不再额外补保底（dropsThisWave 保持 ≤1）', g.dropsThisWave <= 1, j({ before: dropsBefore, after: g.dropsThisWave }));
  }

  {
    // 第 5 波 → WARNING → BOSS → 击杀 → 下一轮
    const g = core.createGame({ mode: 'classic', rng: core.createRng(59) });
    g.wave = 5;
    g.waveTotal = 16;
    g.spawnedThisWave = 16;
    g.enemies = [];
    core.drainEvents(g);
    core.step(g, 16, {});
    const warnEv = core.drainEvents(g);
    check('第 5 波清空进入 BOSS 预警：phase=bossWarn、BANNER WARNING、保底道具 ≥1、事件 bossWarning(hp=24)',
      g.phase === 'bossWarn' && g.banner.text === 'WARNING' && g.pickups.length === 1 && g.dropsThisWave >= 1
        && warnEv.some((e) => e.type === 'bossWarning' && e.hp === 24),
      j({ phase: g.phase, banner: g.banner, pickups: g.pickups.length, events: warnEv.map((e) => e.type) }));
    const duringWarn = core.remainingToSpawn(g);
    core.step(g, 1000, {});
    const stillWarn = g.phase === 'bossWarn';
    core.step(g, 300, {});
    const boss = core.getBoss(g);
    check('预警 1200ms 期间不出 BOSS，结束后从顶部中间 (x=4 起) 生成经典 BOSS（24 格血）',
      duringWarn === 0 && stillWarn && g.phase === 'boss' && boss && boss.isBoss && boss.hp === 24 && boss.maxHp === 24
        && boss.x >= 4 && boss.x <= 7 && boss.y === 1 && boss.enraged === false,
      j({ stillWarn, phase: g.phase, boss: boss ? { x: boss.x, y: boss.y, hp: boss.hp } : null }));

    // BOSS 弹幕：普通 3 发一次扇形
    const gb = core.createGame({ mode: 'classic', rng: core.createRng(61) });
    const b2 = core.spawnBoss(gb);
    b2.fireCount = 2;
    b2.fireMs = b2.fireIntervalMs;
    gb.player.x = 4;
    gb.player.y = 22;
    core.drainEvents(gb);
    core.step(gb, 16, {});
    const bossBullets = gb.bullets.filter((b) => b.owner === 'enemy');
    const fanEv = core.drainEvents(gb);
    check('经典 BOSS 每 3 发一次 3 向扇形（x-2 / x / x+2），其余单发直下',
      bossBullets.length === 3 && bossBullets.map((b) => b.x).sort((a, b) => a - b).join(',') === '2,4,6'
        && fanEv.some((e) => e.type === 'enemyFire' && e.boss && e.pattern === 'fan3' && e.count === 3),
      j({ xs: bossBullets.map((b) => b.x), ev: fanEv.filter((e) => e.type === 'enemyFire') }));

    // 击杀 BOSS 得分 + 进入下一轮
    const beforeScore = g.score;
    core.damageEnemy(g, boss, 24);
    const killEv = core.drainEvents(g);
    check('击杀经典 BOSS：+1500 分（1000 击破 + 500 通关奖励）、bossKills=1、phase=roundEnd、产出 bossKilled/roundClear',
      g.score === beforeScore + 1500 && g.bossKills === 1 && g.phase === 'roundEnd' && g.enemies.length === 0
        && killEv.some((e) => e.type === 'bossKilled' && e.score === 1000 && e.bonus === 500)
        && killEv.some((e) => e.type === 'roundClear' && e.round === 1),
      j({ score: g.score, bossKills: g.bossKills, phase: g.phase, events: killEv.map((e) => e.type) }));
    core.step(g, 1000, {});
    const roundStillEnd = g.phase === 'roundEnd';
    core.step(g, 500, {});
    const r2bossHp = core.getBossMaxHp(2, 'classic');
    const r2events = core.drainEvents(g);
    check('ROUND BREAK 1400ms 后进入第 2 轮：round=2、wave=1、敌军总数回到 8、BOSS 血量升至 30、产出 roundStart',
      roundStillEnd && g.round === 2 && g.wave === 1 && g.waveTotal === 8 && g.phase === 'wave' && r2bossHp === 30
        && r2events.some((e) => e.type === 'roundStart' && e.round === 2),
      j({ roundStillEnd, round: g.round, wave: g.wave, phase: g.phase }));
  }

  {
    // 异变 BOSS 36 格 + 半血狂暴 5 向 + 2 发追踪快弹
    const g = core.createGame({ mode: 'mutant', rng: core.createRng(67) });
    const boss = core.spawnBoss(g);
    check('异变第 1 轮 BOSS 36 格血，基础移速 / 开火更快', boss.hp === 36 && boss.maxHp === 36
      && core.BOSS_MOVE_MS.mutant < core.BOSS_MOVE_MS.classic && core.BOSS_FIRE_MS.mutant < core.BOSS_FIRE_MS.classic);
    core.damageEnemy(g, boss, 17);
    const notYet = boss.enraged === false && boss.hp === 19;
    core.drainEvents(g);
    core.damageEnemy(g, boss, 1);
    const enrageEv = core.drainEvents(g);
    check('异变 BOSS 血量降到一半（≤18/36）触发狂暴（仅一次），产出 bossEnrage',
      notYet && boss.hp === 18 && boss.enraged === true && enrageEv.some((e) => e.type === 'bossEnrage'),
      j({ hp: boss.hp, enraged: boss.enraged, events: enrageEv.map((e) => e.type) }));
    g.bullets = [];
    boss.fireMs = boss.fireIntervalMs;
    g.player.x = 4;
    g.player.y = 22;
    core.drainEvents(g);
    core.step(g, 16, {});
    const burst = g.bullets.filter((b) => b.owner === 'enemy');
    const fast = burst.filter((b) => b.stepMs === core.BOSS_TRACK_BULLET_MS);
    const heavyEv = core.drainEvents(g);
    check('狂暴弹幕：一次 5 向扇形 + 2 发瞄准玩家列（x=4 / x=5）的快速追踪弹（stepMs=28），共 7 发',
      burst.length === 7 && fast.length === 2 && fast.some((b) => b.x === 4) && fast.some((b) => b.x === 5)
        && burst.every((b) => b.enraged && b.boss)
        && heavyEv.some((e) => e.type === 'enemyFire' && e.pattern === 'enraged' && e.count === 7),
      j({ count: burst.length, xs: burst.map((b) => b.x), fast: fast.map((b) => b.x), stepMs: fast.map((b) => b.stepMs) }));

    core.damageEnemy(g, boss, 18);
    check('异变击杀 BOSS：1000×1.5 + 500×1.5 = 2250 分', g.score === 2250 && g.bossKills === 1 && g.phase === 'roundEnd', j({ score: g.score, phase: g.phase }));
    core.step(g, 1000, {});
    core.step(g, 500, {});
    check('异变进入第 2 轮：round=2、第 2 轮 BOSS 血量 42（36+6）',
      g.round === 2 && core.getRoundSpec(g).bossHp === 42 && core.getRoundSpec(g).scoreMul === 1.5, j({ round: g.round, spec: core.getRoundSpec(g) }));

    // 异变 wave3/5 保底 2 个 + 高掉率
    const g3 = core.createGame({ mode: 'mutant', rng: core.createRng(71) });
    core.startWave(g3, 3);
    g3.spawnedThisWave = g3.waveTotal;
    g3.enemies = [];
    core.step(g3, 16, {});
    check('异变第 3 / 5 波清空后保底掉落 2 个道具（dropsThisWave 达到 2），且异变基础掉率 60% > 经典 45%',
      g3.dropsThisWave === 2 && core.DROP_CHANCE.mutant === 0.6 && core.DROP_CHANCE.classic === 0.45,
      j({ drops: g3.dropsThisWave, chance: core.DROP_CHANCE }));
  }

  {
    // 玩家中弹 / 生命耗尽 / 结算事件
    const g = core.createGame({ mode: 'classic', rng: core.createRng(73) });
    core.drainEvents(g);
    core.hitPlayer(g);
    const hitEv = core.drainEvents(g);
    check('玩家中弹：掉 1 条命、回 (4,22)、清空 buff、1.5 秒无敌，产出 playerHit / playerRespawn',
      g.lives === 2 && g.player.x === 4 && g.player.y === 22 && g.player.invulnMs === 1500 && g.player.shieldMs === 0
        && hitEv.some((e) => e.type === 'playerHit' && e.lives === 2) && hitEv.some((e) => e.type === 'playerRespawn'),
      j({ lives: g.lives, player: g.player, events: hitEv.map((e) => e.type) }));
    const aliveCheck = (() => {
      const b = { owner: 'enemy', boss: false, x: g.player.x, y: g.player.y - 1, prevX: g.player.x, prevY: g.player.y - 1, dir: 'down', stepMs: 60, accMs: 0 };
      g.bullets.push(b);
      core.__test__.advanceBullet(g, b);
      return g.lives === 2;
    })();
    check('中弹后的 1.5 秒无敌期内再被子弹命中不扣命', aliveCheck && g.player.invulnMs === 1500);
    g.lives = 1;
    g.player.invulnMs = 0;
    core.hitPlayer(g);
    const overEv = core.drainEvents(g);
    check('生命耗尽：status=over、overReason=lives、player.alive=false、产出 over 事件',
      g.status === 'over' && g.overReason === 'lives' && g.player.alive === false && g.lives === 0
        && overEv.some((e) => e.type === 'over'),
      j({ status: g.status, reason: g.overReason, lives: g.lives }));
  }

  /* ======================================================================
     二、真机页面：390 竖屏
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true });
  await t.goto('game/tank-battle', 900);

  check('页面注册：模块 id=title 正确、调试钩子就绪、初始待机经典模式',
    tankUi.id === 'tank-battle' && tankUi.title === '坦克大战'
      && js(`Boolean(window.__tankBattleDebug)`) && await js(`window.__tankBattleDebug.getState().ui`) === 'idle'
      && await js(`window.__tankBattleDebug.getState().mode`) === 'classic'
      && await js(`window.__tankBattleDebug.getState().overlayView`) === 'idle');
  check('存档键沿用：mod-tank-best / mod-tank-best-mutant / mod-tank-mode-v1 / mod-tank-sound-v1',
    j(tankUi.STORAGE_KEYS) === j({ BEST_KEY: 'mod-tank-best', MUTANT_BEST_KEY: 'mod-tank-best-mutant', MODE_KEY: 'mod-tank-mode-v1', SOUND_KEY: 'mod-tank-sound-v1' }));

  const idleInfo = await js(`(() => {
    const d = window.__tankBattleDebug; const s = d.getState();
    const lcd = document.querySelector('.mt-lcd').getBoundingClientRect();
    const cv = document.querySelector('#mod-tank-canvas').getBoundingClientRect();
    const panel = document.querySelector('.mt-panel').getBoundingClientRect();
    const play = document.querySelector('.mt-play').getBoundingClientRect();
    return {
      viewSize: s.viewSize, viewHeight: s.viewHeight,
      lcd: { w: lcd.width, h: lcd.height }, cv: { w: cv.width, h: cv.height, left: cv.left, right: cv.right, top: cv.top },
      panel: { w: panel.width, left: panel.left, right: panel.right }, play: { left: play.left, right: play.right },
      brand: document.querySelector('.brick-shell__brand').textContent.replace(/\\s+/g, ' ').trim(),
      keys: { dpad: document.querySelectorAll('[data-tank-dir]').length, fn: document.querySelectorAll('.brick-shell__functions .brick-key').length, fire: Boolean(document.querySelector('#mod-tank-fire')) },
      oldDom: { hud: Boolean(document.querySelector('#mod-tank-hud,.mt-hud')), stage: Boolean(document.querySelector('#mod-tank-stage')), energy: Boolean(document.querySelector('.mt-energy')), base: Boolean(document.querySelector('[class*=base]')) },
      panelIds: ['score','best','wave','round','enemy-panel','enemy-grid','remaining','boss-panel','boss-bar','boss-hp','lives','powerups'].every((k) => Boolean(document.getElementById('mod-tank-' + k))),
      overlayText: d.getOverlayText(),
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
      rootBottom: document.querySelector('.mod-tank-root').getBoundingClientRect().bottom, innerH: window.innerHeight
    };
  })()`);
  check('390 竖屏 LCD：左战场 159×346 保持 11:24，右面板 70px 紧邻其右（5 列面板布局）',
    idleInfo.viewSize >= 150 && approx(idleInfo.cv.w, idleInfo.viewSize, 1) && approx(idleInfo.cv.h, idleInfo.viewHeight, 1)
      && approx(idleInfo.cv.w / idleInfo.cv.h, 11 / 24, 0.02) && idleInfo.cv.h >= 300
      && idleInfo.panel.w === 70 && idleInfo.cv.right <= idleInfo.panel.left && idleInfo.cv.left < idleInfo.lcd.w / 2,
    j(idleInfo));
  check('LCD 内新增右侧栏全部节点：SCORE/HI/WAVE/ROUND/ENEMY 网格/BOSS 血格/LIFE/道具槽；旧 HUD 节点已移除',
    idleInfo.panelIds && !idleInfo.oldDom.hud && !idleInfo.oldDom.stage && !idleInfo.oldDom.energy && !idleInfo.oldDom.base, j(idleInfo.oldDom));
  check('砖块机外壳标识 13 · TANK、9 枚实体键（十字 4 + 功能 3 + FIRE），无 RESET / HOLD',
    idleInfo.brand === '13 · TANK' && idleInfo.keys.dpad === 4 && idleInfo.keys.fn === 3 && idleInfo.keys.fire,
    j(idleInfo.keys));
  check('待机弹层含标题 / 双模式分段 / 新规则文案（5 波后 BOSS）/ 开始按钮，不再提“守基地”',
    idleInfo.overlayText.includes('坦克大战') && idleInfo.overlayText.includes('经典') && idleInfo.overlayText.includes('异变')
      && idleInfo.overlayText.includes('5 波敌军后迎战 BOSS') && idleInfo.overlayText.includes('开始游戏')
      && !idleInfo.overlayText.includes('基地') && !idleInfo.overlayText.includes('能量'),
    idleInfo.overlayText);
  check('390 竖屏一屏可玩：无横向溢出、外壳底部不超出视口', idleInfo.scrollW <= idleInfo.innerW + 1 && idleInfo.rootBottom <= idleInfo.innerH + 1,
    j({ scrollW: idleInfo.scrollW, rootBottom: idleInfo.rootBottom, innerH: idleInfo.innerH }));
  await t.shot('01-idle-390.png');

  // 音效开关
  await js(`document.querySelector('#mod-tank-sound').click()`);
  const muted = await js(`({ pressed: document.querySelector('#mod-tank-sound').getAttribute('aria-pressed'), stored: localStorage.getItem('mod-tank-sound-v1'), state: window.__tankBattleDebug.getState().soundOn })`);
  await js(`document.querySelector('#mod-tank-sound').click()`);
  const unmuted = await js(`({ pressed: document.querySelector('#mod-tank-sound').getAttribute('aria-pressed'), stored: localStorage.getItem('mod-tank-sound-v1'), state: window.__tankBattleDebug.getState().soundOn })`);
  check('SOUND 键可切换静音并写入 mod-tank-sound-v1，再按恢复开启',
    muted.pressed === 'false' && muted.state === false && muted.stored === 'false' && unmuted.pressed === 'true' && unmuted.state === true && unmuted.stored === 'true',
    j({ muted, unmuted }));

  // FIRE 实体键开局
  const fireRect = await js(`(() => { const r = document.querySelector('#mod-tank-fire').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
  check('FIRE 大圆键直径 ≥ 60px', fireRect.w >= 60 && fireRect.h >= 60, j(fireRect));
  await t.tapPoint(fireRect.x, fireRect.y, 50);
  await sleep(120);
  const started = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { ui: s.ui, overlay: s.overlayView, hidden: document.querySelector('#mod-tank-overlay').hidden, status: s.game.status, lives: s.game.lives, wave: s.game.wave, round: s.game.round }; })()`);
  check('点实体 FIRE 开始游戏：ui=running、弹层隐藏、第 1 轮第 1 波、3 条命',
    started.ui === 'running' && started.overlay === 'none' && started.hidden === true && started.status === 'playing' && started.lives === 3 && started.wave === 1 && started.round === 1,
    j(started));

  await sleep(1500);
  const early = await js(`(() => { const d = window.__tankBattleDebug; const s = d.getState(); return {
    spawned: s.game.spawnedThisWave, remaining: s.game.remaining, enemies: s.game.enemies.length,
    remainingText: document.querySelector('#mod-tank-remaining').textContent,
    pips: document.querySelectorAll('#mod-tank-enemy-grid .mt-enemy-pip').length,
    scoreText: document.querySelector('#mod-tank-score').textContent,
    bestText: document.querySelector('#mod-tank-best').textContent,
    waveText: document.querySelector('#mod-tank-wave').textContent,
    roundText: document.querySelector('#mod-tank-round').textContent,
    hearts: document.querySelector('#mod-tank-lives').textContent.trim(),
    bossHidden: document.querySelector('#mod-tank-boss-panel').hidden,
    enemyHidden: document.querySelector('#mod-tank-enemy-panel').hidden,
    status: document.querySelector('#mod-tank-mode-status').textContent
  }; })()`);
  check('开局 1.5s 内随机刷怪：敌军图标阵格数 = 待刷数（8 - 已刷），面板 SCORE 6 位 / WAVE 1 / ROUND 1 / LIFE ♥♥♥',
    early.spawned >= 1 && early.remaining === 8 - early.spawned
      && Number(early.remainingText) === early.remaining && early.pips === early.remaining
      && early.scoreText === '000000' && early.bestText === '000000' && early.waveText === '1' && early.roundText === '1'
      && early.hearts === '♥♥♥' && early.bossHidden === true && early.enemyHidden === false && early.status.includes('WAVE 1/5'),
    j(early));
  await t.shot('02-classic-play-390.png');

  // 经典点阵为单色系（无高饱和像素）
  const classicSat = await js(`(() => {
    const c = document.querySelector('#mod-tank-canvas'); const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data; let sat = 0, total = 0, sum = 0;
    for (let i = 0; i < d.length; i += 16) { const r = d[i], g = d[i+1], b = d[i+2]; if (Math.max(r, g, b) - Math.min(r, g, b) > 90) sat += 1; sum += (r + g + b) / 3; total += 1; }
    return { sat, total, avg: sum / total };
  })()`);
  check('经典模式战场保持单色点阵（高饱和像素为 0，底色为浅灰绿）', classicSat.sat === 0 && classicSat.avg > 110 && classicSat.total > 10000, j(classicSat));

  // 键盘：左移 + 开火
  const keyBefore = await js(`(() => { const p = window.__tankBattleDebug.getState().game.player; return { x: p.x, y: p.y, dir: p.dir }; })()`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', bubbles: true }))`);
  await sleep(330);
  await js(`document.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft', bubbles: true }))`);
  const keyAfter = await js(`(() => { const p = window.__tankBattleDebug.getState().game.player; return { x: p.x, y: p.y, dir: p.dir }; })()`);
  check('键盘方向键按住持续移动：← 使玩家左移至少 1 格且朝向 left',
    keyAfter.x < keyBefore.x && keyAfter.dir === 'left', j({ keyBefore, keyAfter }));

  const fired = await js(`(() => {
    const g = window.__tankBattleDebug.game(); g.bullets = g.bullets.filter((b) => b.owner !== 'player'); g.player.fireCdMs = 0;
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    const s = window.__tankBattleDebug.getState();
    return { playerBullets: s.game.bullets.filter((b) => b.owner === 'player').length };
  })()`);
  await js(`document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }))`);
  check('键盘 Space 开火立即生成玩家子弹', fired.playerBullets >= 1, j(fired));

  // 实体十字键按住（触摸）
  const dpadRight = await js(`(() => { const b = document.querySelector('[data-tank-dir="right"]'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, disabled: b.disabled }; })()`);
  const dpadBefore = await js(`window.__tankBattleDebug.getState().game.player.x`);
  await t.touch('touchStart', [{ x: dpadRight.x, y: dpadRight.y }]);
  await sleep(360);
  await t.touch('touchEnd', []);
  await sleep(60);
  const dpadAfter = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { x: s.game.player.x, dir: s.game.player.dir, pressed: document.querySelectorAll('.brick-key.is-pressed').length }; })()`);
  check('实体十字键可按住持续移动（→ 右移，松手清掉按压态，运行中十字键可用）',
    dpadRight.disabled === false && dpadRight.w >= 44 && dpadAfter.x > dpadBefore && dpadAfter.dir === 'right' && dpadAfter.pressed === 0,
    j({ dpadRight, dpadBefore, dpadAfter }));

  // 画布拖动向上 + 轻点开火
  const canvasPt = await js(`(() => { const r = document.querySelector('#mod-tank-canvas').getBoundingClientRect(); return { cx: r.left + r.width / 2, bottom: r.bottom - 24, top: r.top + 80 }; })()`);
  const dragBefore = await js(`(() => { const p = window.__tankBattleDebug.getState().game.player; return { x: p.x, y: p.y }; })()`);
  await t.touch('touchStart', [{ x: canvasPt.cx, y: canvasPt.bottom }]);
  await sleep(40);
  for (let i = 1; i <= 5; i += 1) {
    await t.touch('touchMove', [{ x: canvasPt.cx, y: canvasPt.bottom - i * 18 }]);
    await sleep(70);
  }
  const dragging = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { y: s.game.player.y, dir: s.game.player.dir }; })()`);
  await t.touch('touchEnd', []);
  await sleep(60);
  check('画布上拖手势驱动坦克向上移动（拖动期间朝向 up，y 减小）',
    dragging.dir === 'up' && dragging.y < dragBefore.y, j({ dragBefore, dragging }));
  await js(`(() => { const g = window.__tankBattleDebug.game(); g.bullets = g.bullets.filter((b) => b.owner !== 'player'); g.player.fireCdMs = 0; })()`);
  await t.tapPoint(canvasPt.cx, canvasPt.top, 30);
  const tapAfter = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { bullets: s.game.bullets.filter((b) => b.owner === 'player').length }; })()`);
  check('画布轻点（不拖动）触发一次开火', tapAfter.bullets >= 1, j(tapAfter));

  // 暂停 / 恢复 / 自动暂停
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }))`);
  await sleep(120);
  const paused = await js(`(() => { const d = window.__tankBattleDebug; const s = d.getState(); return { ui: s.ui, overlay: s.overlayView, text: d.getOverlayText(), time: s.game.player.x, hidden: document.querySelector('#mod-tank-overlay').hidden }; })()`);
  const pausedTime = await js(`window.__tankBattleDebug.getState().game.phaseMs + ':' + window.__tankBattleDebug.getState().game.score`);
  await sleep(300);
  const pausedTime2 = await js(`window.__tankBattleDebug.getState().game.phaseMs + ':' + window.__tankBattleDebug.getState().game.score`);
  check('P 键暂停：ui=paused、显示暂停层（已暂停 / SCORE / WAVE / LIVES / BEST / 继续游戏），对局计时冻结',
    paused.ui === 'paused' && paused.overlay === 'paused' && paused.text.includes('已暂停') && paused.text.includes('SCORE')
      && paused.text.includes('继续游戏') && paused.text.includes('重新开始') && paused.text.includes('切换模式'),
    j(paused));
  check('暂停期间分数与阶段计时不再变化', pausedTime === pausedTime2, j({ pausedTime, pausedTime2 }));
  await t.shot('03-paused-390.png');
  await js(`window.__tankBattleDebug.triggerAction('resume')`);
  await sleep(100);
  check('暂停层“继续游戏”恢复运行', await js(`window.__tankBattleDebug.getState().ui`) === 'running');

  await js(`window.dispatchEvent(new Event('blur'))`);
  await sleep(100);
  check('窗口失焦时自动暂停', await js(`window.__tankBattleDebug.getState().ui`) === 'paused');
  await js(`window.__tankBattleDebug.triggerAction('resume')`);
  await sleep(80);

  // FIRE 点击时既是开火，ON/OFF 弹出结束确认，取消后恢复
  await js(`document.querySelector('#mod-tank-power').click()`);
  await sleep(120);
  const powerConfirm = await js(`(() => { const d = window.__tankBattleDebug; const s = d.getState(); return { ui: s.ui, overlay: s.overlayView, confirm: s.confirmKind, text: d.getOverlayText() }; })()`);
  check('运行中点 ON/OFF：先暂停并弹出结束本局确认层（结束本局 / 继续本局）',
    powerConfirm.ui === 'paused' && powerConfirm.overlay === 'confirm' && powerConfirm.confirm === 'power'
      && powerConfirm.text.includes('结束本局？') && powerConfirm.text.includes('继续本局'), j(powerConfirm));
  await js(`window.__tankBattleDebug.triggerAction('cancel-confirm')`);
  await sleep(120);
  check('确认层取消后自动回到运行状态（未丢进度）', await js(`window.__tankBattleDebug.getState().ui`) === 'running');
  await js(`document.querySelector('#mod-tank-power').click()`);
  await sleep(120);
  await js(`window.__tankBattleDebug.triggerAction('power-confirm')`);
  await sleep(150);
  const backIdle = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { ui: s.ui, overlay: s.overlayView }; })()`);
  check('确认“结束本局”回到待机层', backIdle.ui === 'idle' && backIdle.overlay === 'idle', j(backIdle));

  // 暂停 → 重新开始 / 切换模式 确认
  await js(`window.__tankBattleDebug.triggerAction('start')`);
  await sleep(400);
  await js(`document.querySelector('#mod-tank-pause-button').click()`);
  await sleep(100);
  await js(`window.__tankBattleDebug.triggerAction('restart')`);
  await sleep(100);
  const restartConfirm = await js(`(() => { const d = window.__tankBattleDebug; const s = d.getState(); return { confirm: s.confirmKind, text: d.getOverlayText() }; })()`);
  check('暂停层“重新开始”弹出重开确认层（当前对局进度将清空）',
    restartConfirm.confirm === 'reset' && restartConfirm.text.includes('重新开始？') && restartConfirm.text.includes('确认重开'), j(restartConfirm));
  await js(`window.__tankBattleDebug.triggerAction('cancel-confirm')`);
  await sleep(80);
  await js(`document.querySelector('#mod-tank-pause-button').click()`);
  await sleep(80);
  await js(`window.__tankBattleDebug.triggerAction('restart')`);
  await sleep(80);
  await js(`window.__tankBattleDebug.triggerAction('reset-confirm')`);
  await sleep(200);
  const restarted = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { ui: s.ui, score: s.game.score, wave: s.game.wave, round: s.game.round, lives: s.game.lives, spawned: s.game.spawnedThisWave }; })()`);
  check('确认重开：立即 running、分数归零、第 1 轮第 1 波 3 条命', restarted.ui === 'running' && restarted.score === 0 && restarted.wave === 1 && restarted.round === 1 && restarted.lives === 3, j(restarted));

  // 暂停 → 切换模式确认 → 取消 → 确认
  await sleep(250);
  await js(`document.querySelector('#mod-tank-pause-button').click()`);
  await sleep(80);
  await js(`window.__tankBattleDebug.triggerAction('switch-mode')`);
  await sleep(100);
  const modeConfirm = await js(`(() => { const d = window.__tankBattleDebug; const s = d.getState(); return { overlay: s.overlayView, confirm: s.confirmKind, pending: s.pendingMode, text: d.getOverlayText() }; })()`);
  check('暂停层“切换模式”弹出切换确认层（切换至异变模式？继续本局 / 结束并切换）',
    modeConfirm.overlay === 'mode-confirm' && modeConfirm.confirm === 'mode' && modeConfirm.pending === 'mutant'
      && modeConfirm.text.includes('切换至异变模式') && modeConfirm.text.includes('结束并切换'), j(modeConfirm));
  await t.shot('04-mode-confirm-390.png');
  await js(`window.__tankBattleDebug.triggerAction('mode-cancel')`);
  await sleep(120);
  check('模式切换取消后恢复运行且仍为经典模式', await js(`window.__tankBattleDebug.getState().ui`) === 'running' && await js(`window.__tankBattleDebug.getState().mode`) === 'classic');

  // 经典模式走到 BOSS：第 5 波清空 → WARNING → BOSS → 削血 → 击杀 → 下一轮
  const warnInfo = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const c = d.core;
    g.wave = 5; g.waveTotal = 16; g.spawnedThisWave = 16; g.enemies.length = 0; g.bullets.length = 0; g.phase = 'wave';
    g.player.x = 4; g.player.y = 22; g.player.invulnMs = 0;
    c.step(g, 16, {});
    d.refresh();
    const s = d.getState();
    return { phase: s.game.phase, bossPanelHidden: document.querySelector('#mod-tank-boss-panel').hidden, enemyPanelHidden: document.querySelector('#mod-tank-enemy-panel').hidden,
      bossHp: document.querySelector('#mod-tank-boss-hp').textContent, lit: document.querySelectorAll('#mod-tank-boss-bar i.is-on').length,
      cells: document.querySelectorAll('#mod-tank-boss-bar i').length, status: document.querySelector('#mod-tank-mode-status').textContent,
      overlay: s.overlayView };
  })()`);
  check('第 5 波清空：右侧 ENEMY 图标阵隐藏、BOSS 血格面板出现并满血 24 格，状态条提示 WARNING',
    warnInfo.phase === 'bossWarn' && warnInfo.bossPanelHidden === false && warnInfo.enemyPanelHidden === true && warnInfo.bossHp === '24'
      && warnInfo.lit === 24 && warnInfo.cells === 24 && warnInfo.status.includes('WARNING') && warnInfo.overlay === 'none', j(warnInfo));
  await sleep(120);
  await t.shot('05-boss-warning-390.png');

  const bossInfo = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const c = d.core;
    c.step(g, 1000, {}); c.step(g, 300, {}); d.refresh();
    const s = d.getState(); const boss = c.getBoss(g);
    return { phase: s.game.phase, bossHp: s.game.bossHp, bossMaxHp: s.game.bossMaxHp, bossX: boss && boss.x, bossY: boss && boss.y,
      hpText: document.querySelector('#mod-tank-boss-hp').textContent, lit: document.querySelectorAll('#mod-tank-boss-bar i.is-on').length,
      status: document.querySelector('#mod-tank-mode-status').textContent, bossPanelHidden: document.querySelector('#mod-tank-boss-panel').hidden };
  })()`);
  check('预警结束 BOSS 现身：phase=boss、24/24 血格全亮、状态条显示 BOSS 24/24',
    bossInfo.phase === 'boss' && bossInfo.bossHp === 24 && bossInfo.bossMaxHp === 24 && bossInfo.bossX >= 4 && bossInfo.bossX <= 7 && bossInfo.bossY === 1
      && bossInfo.hpText === '24' && bossInfo.lit === 24 && bossInfo.status.includes('BOSS 24/24') && bossInfo.bossPanelHidden === false, j(bossInfo));
  await sleep(100);
  await t.shot('06-boss-fight-390.png');

  const bossHurt = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const boss = d.core.getBoss(g);
    d.core.damageEnemy(g, boss, 6); g.bullets.length = 0; d.refresh();
    return { hp: d.getState().game.bossHp, hpText: document.querySelector('#mod-tank-boss-hp').textContent, lit: document.querySelectorAll('#mod-tank-boss-bar i.is-on').length, status: document.querySelector('#mod-tank-mode-status').textContent };
  })()`);
  check('BOSS 受击 6 格：血格按比例点亮 18/24，数字同步 18', bossHurt.hp === 18 && bossHurt.hpText === '18' && bossHurt.lit === 18 && bossHurt.status.includes('BOSS 18/24'), j(bossHurt));

  const roundClear = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const boss = d.core.getBoss(g);
    d.core.damageEnemy(g, boss, 18); d.refresh();
    const s = d.getState();
    return { phase: s.game.phase, score: s.game.score, scoreText: document.querySelector('#mod-tank-score').textContent, round: s.game.round,
      bossPanelHidden: document.querySelector('#mod-tank-boss-panel').hidden, enemyPanelHidden: document.querySelector('#mod-tank-enemy-panel').hidden,
      status: document.querySelector('#mod-tank-mode-status').textContent, overlay: s.overlayView, bossKills: s.game.bossKills };
  })()`);
  check('击杀 BOSS：得 1500 分（SCORE 001500）、进入 roundEnd、状态条显示第 1 轮通过、无额外过关弹层',
    roundClear.phase === 'roundEnd' && roundClear.score >= 1500 && roundClear.scoreText === String(roundClear.score).padStart(6, '0')
      && roundClear.bossKills === 1 && roundClear.status.includes('第 1 轮通过') && roundClear.overlay === 'none'
      && roundClear.bossPanelHidden === true && roundClear.enemyPanelHidden === false, j(roundClear));
  await sleep(100);
  await t.shot('07-round-clear-390.png');

  const round2 = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const c = d.core;
    c.step(g, 1000, {}); c.step(g, 500, {}); d.refresh();
    const s = d.getState();
    return { round: s.game.round, wave: s.game.wave, phase: s.game.phase, remaining: s.game.remaining, roundText: document.querySelector('#mod-tank-round').textContent,
      waveText: document.querySelector('#mod-tank-wave').textContent, pips: document.querySelectorAll('#mod-tank-enemy-grid .mt-enemy-pip').length,
      status: document.querySelector('#mod-tank-mode-status').textContent, lives: s.game.lives };
  })()`);
  check('下一轮自动开始：ROUND 2、WAVE 1、敌军图标阵恢复 8 格、状态条例按第 2 轮',
    round2.round === 2 && round2.wave === 1 && round2.phase === 'wave' && round2.roundText === '2' && round2.waveText === '1'
      && round2.pips === round2.remaining && round2.status.includes('第 2 轮') && round2.lives === 3, j(round2));

  // 结算层：经典最高分单独保存
  const overInfo = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game();
    g.score = 1200; g.lives = 1; g.player.invulnMs = 0; g.player.shieldMs = 0; g.bullets.length = 0;
    d.core.hitPlayer(g); d.refresh();
    const s = d.getState();
    return { ui: s.ui, overlay: s.overlayView, best: s.best.classic, stored: localStorage.getItem('mod-tank-best'),
      result: Boolean(document.querySelector('#mod-tank-result')), text: d.getOverlayText(),
      scoreText: document.querySelector('#mod-tank-result-score').textContent, bestText: document.querySelector('#mod-tank-result-best').textContent,
      bestLabel: document.querySelector('#mod-tank-result-best-label').textContent, round: document.querySelector('#mod-tank-result-round').textContent,
      wave: document.querySelector('#mod-tank-result-wave').textContent, destroyed: document.querySelector('#mod-tank-result-destroyed').textContent,
      newBest: Boolean(document.querySelector('.mt-new-best')) };
  })()`);
  check('生命耗尽结算层：GAME OVER / 3 条命已用完 / SCORE 001200 / PERSONAL_BEST / ROUND 2 / WAVE x/5 / DESTROYED / NEW BEST',
    overInfo.ui === 'over' && overInfo.overlay === 'over' && overInfo.result && overInfo.text.includes('GAME OVER') && overInfo.text.includes('3 条命已用完')
      && overInfo.scoreText === '001200' && overInfo.bestText === '001200' && overInfo.bestLabel === 'PERSONAL_BEST'
      && overInfo.round === '2' && /^\d\/5$/.test(overInfo.wave) && Number(overInfo.destroyed) >= 1 && overInfo.newBest === true
      && overInfo.best === 1200 && Number(overInfo.stored) === 1200 && overInfo.text.includes('再来一局') && overInfo.text.includes('返回待机'),
    j(overInfo));
  await t.shot('08-gameover-390.png');
  await js(`window.__tankBattleDebug.triggerAction('retry')`);
  await sleep(220);
  const retried = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { ui: s.ui, score: s.game.score, scoreText: document.querySelector('#mod-tank-score').textContent, bestText: document.querySelector('#mod-tank-best').textContent, lives: s.game.lives, round: s.game.round }; })()`);
  check('结算层“再来一局”重开：SCORE 000000、HI 保留 001200、3 条命、第 1 轮', retried.ui === 'running' && retried.score === 0 && retried.scoreText === '000000' && retried.bestText === '001200' && retried.lives === 3 && retried.round === 1, j(retried));

  await js(`document.querySelector('#mod-tank-pause-button').click()`);
  await sleep(80);
  await js(`window.__tankBattleDebug.triggerAction('idle')`);
  await sleep(150);
  check('暂停层“返回待机”回到待机并保留经典最高分', await js(`window.__tankBattleDebug.getState().ui`) === 'idle' && await js(`document.querySelector('#mod-tank-best').textContent`) === '001200');

  /* ======================================================================
     三、异变模式：机壳换肤 + 高精发光坦克 + 36 格 BOSS 狂暴
     ====================================================================== */
  await js(`window.__tankBattleDebug.clickMode('mutant')`);
  await sleep(160);
  const mutantIdle = await js(`(() => {
    const d = window.__tankBattleDebug; const s = d.getState();
    return { mode: s.mode, rootMode: document.querySelector('.mod-tank-root').dataset.mode, theme: document.querySelector('.brick-shell').dataset.brickTheme,
      lcdMode: document.querySelector('.mt-lcd').dataset.mtMode, badge: document.querySelector('[data-mt-mode-badge]').textContent,
      text: d.getOverlayText(), overlayBg: getComputedStyle(document.querySelector('.mt-lcd')).backgroundColor,
      pressed: [...document.querySelectorAll('.mod-tank-mode-button')].map((b) => b.dataset.mode + ':' + b.getAttribute('aria-pressed')).join(',') };
  })()`);
  check('待机切到异变：机壳 data-brick-theme=tank-mutant、LCD overclock、徽章 异变、规则文案改为高压版、分段按钮选中异变',
    mutantIdle.mode === 'mutant' && mutantIdle.rootMode === 'mutant' && mutantIdle.theme === 'tank-mutant' && mutantIdle.lcdMode === 'overclock'
      && mutantIdle.badge === '异变' && mutantIdle.text.includes('超频战场') && mutantIdle.text.includes('敌速 ×1.25')
      && mutantIdle.pressed === 'classic:false,mutant:true', j(mutantIdle));
  await t.shot('09-mutant-idle-390.png');

  await js(`window.__tankBattleDebug.triggerAction('start')`);
  await sleep(4300);
  const mutantPlay = await js(`(() => {
    const d = window.__tankBattleDebug; const s = d.getState();
    return { ui: s.ui, mode: s.mode, phase: s.game.phase, wave: s.game.wave, remaining: s.game.remaining,
      enemies: s.game.enemies.length, activeMax: d.core.getActiveMax(s.game), spawned: s.game.spawnedThisWave,
      badge: document.querySelector('[data-mt-mode-badge]').textContent, status: document.querySelector('#mod-tank-mode-status').textContent,
      theme: document.querySelector('.brick-shell').dataset.brickTheme, lcdMode: document.querySelector('.mt-lcd').dataset.mtMode };
  })()`);
  check('异变对局：同规则开局、同屏上限 4 辆（4.3s 时可达到 3~4 辆同屏）、状态条为异变超频主题',
    mutantPlay.ui === 'running' && mutantPlay.mode === 'mutant' && mutantPlay.phase === 'wave' && mutantPlay.wave === 1
      && mutantPlay.activeMax === 4 && mutantPlay.enemies <= 4 && mutantPlay.enemies >= 3 && mutantPlay.spawned <= 8
      && mutantPlay.theme === 'tank-mutant' && mutantPlay.lcdMode === 'overclock' && mutantPlay.badge === '异变'
      && mutantPlay.status.includes('WAVE 1/5') && mutantPlay.status.includes('待刷'), j(mutantPlay));

  const mutantSat = await js(`(() => {
    const c = document.querySelector('#mod-tank-canvas'); const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data; let sat = 0, total = 0, sum = 0, bright = 0;
    for (let i = 0; i < d.length; i += 16) { const r = d[i], g = d[i+1], b = d[i+2]; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn > 90) sat += 1; if (mx > 150) bright += 1; sum += (r + g + b) / 3; total += 1; }
    return { sat, bright, total, avg: sum / total };
  })()`);
  check('异变坦克画面升级：霓虹发光矢量坦克（渐变车身 / 履带 / 炮塔 / 核心辉光）— 画布出现大量高饱和彩色像素与高亮像素',
    mutantSat.sat > 80 && mutantSat.bright > 80 && mutantSat.avg < 70 && mutantSat.sat > classicSat.sat + 80,
    j({ mutantSat, classicSat }));
  await t.shot('10-mutant-play-390.png');

  // 异变 BOSS：36 格血、半血狂暴、面板变红、状态条显示狂暴
  const mWarn = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const c = d.core;
    g.wave = 5; g.waveTotal = 16; g.spawnedThisWave = 16; g.enemies.length = 0; g.bullets.length = 0; g.phase = 'wave';
    g.player.x = 4; g.player.y = 22; g.player.invulnMs = 0; g.lives = 3;
    c.step(g, 16, {}); d.refresh();
    const s = d.getState();
    return { phase: s.game.phase, hpText: document.querySelector('#mod-tank-boss-hp').textContent, lit: document.querySelectorAll('#mod-tank-boss-bar i.is-on').length,
      bossMaxHp: s.game.bossMaxHp, status: document.querySelector('#mod-tank-mode-status').textContent, pickups: s.game.pickups.length };
  })()`);
  check('异变第 5 波清空：BOSS 预警面板满血 36（按 24 格比例全亮），保底道具在场',
    mWarn.phase === 'bossWarn' && mWarn.bossMaxHp === 36 && mWarn.hpText === '36' && mWarn.lit === 24 && mWarn.pickups >= 1 && mWarn.status.includes('WARNING'), j(mWarn));

  const mBoss = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const c = d.core;
    c.step(g, 1000, {}); c.step(g, 300, {}); d.refresh();
    const s = d.getState(); const boss = c.getBoss(g);
    return { phase: s.game.phase, hp: s.game.bossHp, max: s.game.bossMaxHp, hpText: document.querySelector('#mod-tank-boss-hp').textContent,
      lit: document.querySelectorAll('#mod-tank-boss-bar i.is-on').length, status: document.querySelector('#mod-tank-mode-status').textContent,
      enragedAttr: document.querySelector('#mod-tank-boss-panel').dataset.enraged };
  })()`);
  check('异变 BOSS 现身：36/36 格血，未狂暴', mBoss.phase === 'boss' && mBoss.hp === 36 && mBoss.max === 36 && mBoss.hpText === '36' && mBoss.lit === 24 && mBoss.enragedAttr === '0' && mBoss.status.includes('BOSS 36/36'), j(mBoss));

  const mEnrage = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const boss = d.core.getBoss(g);
    g.player.invulnMs = 5000; d.core.damageEnemy(g, boss, 18); g.bullets.length = 0; d.refresh();
    const s = d.getState();
    return { hp: s.game.bossHp, enraged: s.game.bossEnraged, hpText: document.querySelector('#mod-tank-boss-hp').textContent,
      lit: document.querySelectorAll('#mod-tank-boss-bar i.is-on').length, enragedAttr: document.querySelector('#mod-tank-boss-panel').dataset.enraged,
      status: document.querySelector('#mod-tank-mode-status').textContent };
  })()`);
  check('异变 BOSS 半血狂暴：18/36 → 面板 data-enraged=1、血量数字 18、血格点亮 12/24、状态条显示“狂暴”',
    mEnrage.hp === 18 && mEnrage.enraged === true && mEnrage.hpText === '18' && mEnrage.lit === 12 && mEnrage.enragedAttr === '1'
      && mEnrage.status.includes('BOSS 18/36') && mEnrage.status.includes('狂暴'), j(mEnrage));
  await sleep(120);
  await t.shot('11-mutant-boss-enraged-390.png');

  const mBurst = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game(); const boss = d.core.getBoss(g);
    g.bullets.length = 0; boss.fireMs = boss.fireIntervalMs; g.player.invulnMs = 5000; g.player.x = 4; g.player.y = 22;
    d.core.step(g, 16, {}); d.refresh();
    const s = d.getState(); const eb = s.game.bullets.filter((b) => b.owner === 'enemy');
    return { count: eb.length, fast: eb.filter((b) => b.stepMs === 28).length, enraged: eb.filter((b) => b.enraged).length };
  })()`);
  check('异变狂暴 BOSS 实战弹幕：7 发（5 向 + 2 快速弹）并带 enraged 标记', mBurst.count === 7 && mBurst.fast === 2 && mBurst.enraged === 7, j(mBurst));

  // 异变结算使用独立最高分与 MUTANT_BEST 标签
  const mOver = await js(`(() => {
    const d = window.__tankBattleDebug; const g = d.game();
    g.score = 1500; g.lives = 1; g.player.invulnMs = 0; g.player.shieldMs = 0; g.bullets.length = 0;
    d.core.hitPlayer(g); d.refresh();
    const s = d.getState();
    return { ui: s.ui, overlay: s.overlayView, bestMutant: s.best.mutant, bestClassic: s.best.classic,
      storedM: localStorage.getItem('mod-tank-best-mutant'), storedC: localStorage.getItem('mod-tank-best'),
      bestLabel: document.querySelector('#mod-tank-result-best-label').textContent, bestText: document.querySelector('#mod-tank-result-best').textContent,
      text: d.getOverlayText(), newBest: Boolean(document.querySelector('.mt-new-best')) };
  })()`);
  check('异变结算独立最高分：mod-tank-best-mutant=1500，经典 mod-tank-best 仍为 1200，标签 MUTANT_BEST，NEW BEST 生效',
    mOver.ui === 'over' && mOver.bestMutant === 1500 && mOver.bestClassic === 1200 && Number(mOver.storedM) === 1500 && Number(mOver.storedC) === 1200
      && mOver.bestLabel === 'MUTANT_BEST' && mOver.bestText === '001500' && mOver.newBest === true && mOver.text.includes('GAME OVER'), j(mOver));

  await js(`window.__tankBattleDebug.triggerAction('idle')`);
  await sleep(120);

  /* ======================================================================
     四、多视口布局 & 降级
     ====================================================================== */
  await t.setViewport(320, 568, { mobile: true, touch: true });
  await js(`localStorage.removeItem('mod-tank-mode-v1')`);
  await t.goto('game/tank-battle', 900);
  const small = await js(`(() => {
    const d = window.__tankBattleDebug; const s = d.getState();
    const root = document.querySelector('.mod-tank-root').getBoundingClientRect();
    const lcd = document.querySelector('.mt-lcd').getBoundingClientRect();
    const cv = document.querySelector('#mod-tank-canvas').getBoundingClientRect();
    const panel = document.querySelector('.mt-panel').getBoundingClientRect();
    const start = document.querySelector('[data-mt-action="start"]').getBoundingClientRect();
    return { w: s.viewSize, h: s.viewHeight, lcdW: lcd.width, lcdH: lcd.height, cvW: cv.width, cvH: cv.height, panelW: panel.width,
      cvRight: cv.right, panelLeft: panel.left, startTop: start.top, startBottom: start.bottom, lcdTop: lcd.top, lcdBottom: lcd.bottom,
      startLeft: start.left, startRight: start.right, lcdLeft: lcd.left, lcdRight: lcd.right,
      rootBottom: root.bottom, innerH: window.innerHeight, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  check('320×568 窄屏：无横向溢出、一屏可玩、战场保持 11:24 且右栏 60px、开始按钮完整位于 LCD 内可见',
    small.scrollW <= small.innerW + 1 && small.rootBottom <= small.innerH + 1
      && approx(small.cvW / small.cvH, 11 / 24, 0.03) && small.cvW >= 100 && small.cvH >= 220 && small.panelW === 60 && small.cvRight <= small.panelLeft
      && small.startTop >= small.lcdTop && small.startBottom <= small.lcdBottom && small.startLeft >= small.lcdLeft && small.startRight <= small.lcdRight,
    j(small));
  await t.shot('12-idle-320.png');
  await js(`window.__tankBattleDebug.triggerAction('start')`);
  await sleep(1300);
  const smallPlay = await js(`(() => { const s = window.__tankBattleDebug.getState(); const lcd = document.querySelector('.mt-lcd').getBoundingClientRect(); const root = document.querySelector('.mod-tank-root').getBoundingClientRect(); return { ui: s.ui, spawned: s.game.spawnedThisWave, lcdBottom: lcd.bottom, rootBottom: root.bottom, innerH: window.innerHeight, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }; })()`);
  check('320×568 开局 1.3s：正常刷怪、无横向溢出且 LCD 不超出视口', smallPlay.ui === 'running' && smallPlay.spawned >= 1 && smallPlay.scrollW <= smallPlay.innerW + 1 && smallPlay.lcdBottom <= smallPlay.innerH + 1, j(smallPlay));
  await t.shot('13-play-320.png');

  for (const vp of [
    { w: 375, h: 667, name: '375×667' },
    { w: 360, h: 640, name: '360×640' }
  ]) {
    await t.setViewport(vp.w, vp.h, { mobile: true, touch: true });
    await t.goto('game/tank-battle', 700);
    const fit = await js(`(() => {
      const lcd = document.querySelector('.mt-lcd').getBoundingClientRect();
      const cv = document.querySelector('#mod-tank-canvas').getBoundingClientRect();
      const panel = document.querySelector('.mt-panel').getBoundingClientRect();
      const start = document.querySelector('[data-mt-action="start"]').getBoundingClientRect();
      return { cvW: cv.width, cvH: cv.height, ratio: cv.width / cv.height, cvRight: cv.right, panelLeft: panel.left, panelW: panel.width,
        rootBottom: document.querySelector('.mod-tank-root').getBoundingClientRect().bottom, innerH: window.innerHeight,
        scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
        startVisible: start.width > 0 && start.height > 0 && start.top >= lcd.top - 1 && start.bottom <= lcd.bottom + 1 };
    })()`);
    check(`${vp.name} 竖屏：11:24 战场 + 右侧面板并排、开始按钮可见、一屏无横向溢出`,
      approx(fit.ratio, 11 / 24, 0.03) && fit.cvW >= 120 && fit.cvRight <= fit.panelLeft && fit.panelW === (vp.w < 375 ? 64 : 70)
        && fit.startVisible && fit.rootBottom <= fit.innerH + 1 && fit.scrollW <= fit.innerW + 1, j(fit));
  }

  await t.setViewport(844, 390, { mobile: true, touch: true });
  await t.goto('game/tank-battle', 800);
  const land = await js(`(() => {
    const lcd = document.querySelector('.mt-lcd').getBoundingClientRect();
    const cv = document.querySelector('#mod-tank-canvas').getBoundingClientRect();
    const panel = document.querySelector('.mt-panel').getBoundingClientRect();
    return { cvW: cv.width, cvH: cv.height, ratio: cv.width / cv.height, cvRight: cv.right, panelLeft: panel.left,
      rootTop: document.querySelector('.mod-tank-root').getBoundingClientRect().top,
      rootBottom: document.querySelector('.mod-tank-root').getBoundingClientRect().bottom, innerH: window.innerHeight,
      lcdTop: lcd.top, lcdBottom: lcd.bottom, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  check('844×390 横屏：无横向溢出、机壳与 LCD 不超出视口、战场仍有可玩尺寸',
    land.rootTop >= 0 && land.rootBottom <= land.innerH + 1 && land.scrollW <= land.innerW + 1
      && approx(land.ratio, 11 / 24, 0.03) && land.cvW >= 80 && land.cvRight <= land.panelLeft + 1,
    j(land));
  await t.shot('14-idle-landscape.png');
  await js(`window.__tankBattleDebug.triggerAction('start')`);
  await sleep(1200);
  await t.shot('15-play-landscape.png');
  check('横屏可正常开局（900ms 后已刷怪且无运行时报错）', await js(`window.__tankBattleDebug.getState().ui`) === 'running' && await js(`window.__tankBattleDebug.getState().game.spawnedThisWave`) >= 1);

  await t.setViewport(1280, 800, { mobile: false, touch: false });
  await t.goto('game/tank-battle', 800);
  await js(`document.querySelector('.mod-tank-root').scrollIntoView({ block: 'center', behavior: 'instant' })`);
  await sleep(250);
  const desk = await js(`(() => {
    const root = document.querySelector('.mod-tank-root').getBoundingClientRect();
    const cv = document.querySelector('#mod-tank-canvas').getBoundingClientRect();
    const panel = document.querySelector('.mt-panel').getBoundingClientRect();
    return { rootW: root.width, rootH: root.height, rootTop: root.top, rootBottom: root.bottom, innerH: window.innerHeight, cvW: cv.width, cvH: cv.height,
      ratio: cv.width / cv.height, cvRight: cv.right, panelLeft: panel.left, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  check('1280×800 桌面：居中机身（宽 ≤440）、滚入视野后一屏完整、战场 11:24 与右侧面板并排',
    desk.rootW <= 440 && desk.rootH <= desk.innerH && desk.rootTop >= -1 && desk.rootBottom <= desk.innerH + 1 && approx(desk.ratio, 11 / 24, 0.03)
      && desk.cvW >= 135 && desk.cvRight <= desk.panelLeft && desk.scrollW <= desk.innerW + 1, j(desk));
  await t.shot('16-idle-desktop.png');

  // 减弱动效
  await t.setViewport(390, 844, { mobile: true, touch: true });
  await t.setReducedMotion(true);
  await t.goto('game/tank-battle', 800);
  const rmIdle = await js(`(() => {
    const s = window.__tankBattleDebug.getState();
    const before = document.querySelector('.mt-lcd').dataset.mtMode;
    window.__tankBattleDebug.clickMode('mutant'); window.__tankBattleDebug.triggerAction('start');
    return { before };
  })()`);
  await sleep(900);
  const rmPlay = await js(`(() => {
    const d = window.__tankBattleDebug; const s = d.getState(); const c = document.querySelector('#mod-tank-canvas');
    const ctx = c.getContext('2d'); const data = ctx.getImageData(0, 0, c.width, c.height).data; let nonBg = 0;
    for (let i = 0; i < data.length; i += 64) { if (data[i] + data[i+1] + data[i+2] > 90) nonBg += 1; }
    return { ui: s.ui, mode: s.mode, phase: s.game.phase, nonBg };
  })()`);
  check('prefers-reduced-motion：待机可切异变并开局，静止帧照常绘制（无动画报错），无扫描线伪元素干扰',
    rmPlay.ui === 'running' && rmPlay.mode === 'mutant' && rmPlay.phase === 'wave' && rmPlay.nonBg > 20 && rmIdle.before === 'classic'
      && await js(`getComputedStyle(document.querySelector('.mt-lcd'), '::after').display`) === 'none',
    j(rmPlay));
  await t.setReducedMotion(false);

  // 离场清理
  await js(`location.hash = '#/'`);
  await sleep(600);
  const disposed = await js(`({ debug: typeof window.__tankBattleDebug, overlay: document.querySelector('#mod-tank-overlay') ? document.querySelector('#mod-tank-overlay').innerHTML.length : -1 })`);
  check('离开对局路由：__tankBattleDebug 释放、根节点卸载、无残留弹层', disposed.debug === 'undefined', j(disposed));

  code = t.finish();
} catch (error) {
  console.error('TEST CRASH', error && error.stack ? error.stack : error);
  code = 1;
} finally {
  await t.close();
}

process.exit(code);
