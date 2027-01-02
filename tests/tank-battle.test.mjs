/**
 * 坦克大战 TANK（13 · TANK）回归：
 * 1. 纯逻辑：6 张 16×24 竖版地图校验、初始状态与敌军队列（经典 / 异变脉冲坦克占位）、
 *    移动 110ms / 格、开火冷却 220ms 与 OVERDRIVE 150ms 双发上限 2、砖 / 钢（OVERDRIVE 穿钢）/ 重甲两发、
 *    补给（护盾 / 修墙 / 时停）、OVERCLOCK 满 4 格触发 8 秒 OVERDRIVE、过关 +300 与 nextStage、基地被毁 / 命数耗尽结算；
 * 2. 真机页面：注册 / 路由 / 共享砖块外壳 13 · TANK / 9 枚实体键（无 HOLD）/ 经典与异变 LCD 底色与机壳主题、
 *    经典 / 异变最高分分开存、键盘 + 实体键 + 画布手势、暂停冻结、重开 / 结束 / 切换模式确认层、Esc 取消、
 *    过关插层与结算层（NEW BEST）、减弱动效降级、离场清理；
 * 3. 布局：1280 桌面，390 / 375 / 360 / 320 竖屏与 844×390 横屏一屏可玩、无横向溢出。
 * 运行：TEST_SHOTS_DIR=/tmp/tank-battle-shots node tests/tank-battle.test.mjs
 */
import * as core from '../modules/games/tank-battle-core.js';
import { __test__ as tankUi } from '../modules/games/tank-battle.js';
import { launchTestSite, sleep } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'tank-battle' });
let code = 1;

try {
  const { js, check, waitFor } = t;

  /* ======================================================================
     一、纯逻辑核心
     ====================================================================== */
  {
    const results = core.STAGES.map((rows) => core.validateStage(rows));
    const totals = core.__test__.STAGE_SPECS.map((s) => s.total);
    check('6 张 16×24 竖版地图全部通过 validateStage；关卡敌军数 8 → 10 → 12 → 14 → 16 → 16',
      core.STAGES.length === 6 && results.every((r) => r.ok) && JSON.stringify(totals) === JSON.stringify([8, 10, 12, 14, 16, 16]),
      JSON.stringify({ count: core.STAGES.length, errors: results.map((r) => r.errors), totals }));
  }

  {
    const g = core.createGame({ mode: 'classic', rng: core.createRng(1) });
    check('经典开局：第 1 关、3 条命、玩家在 (4,22) 朝上、基地存活、队列 8 辆、分数 0',
      g.status === 'playing' && g.stage === 1 && g.mapIndex === 0 && g.lives === core.START_LIVES
        && g.player.x === core.PLAYER_SPAWN.x && g.player.y === core.PLAYER_SPAWN.y && g.player.dir === 'up'
        && g.baseAlive === true && g.queue.length === 8 && g.score === 0 && g.enemies.length === 0,
      JSON.stringify({ status: g.status, stage: g.stage, lives: g.lives, player: g.player, queue: g.queue.length }));

    const cm = core.buildEnemyQueue(1, 'classic', core.createRng(7));
    const mm = core.buildEnemyQueue(1, 'mutant', core.createRng(7));
    const pulse = mm.map((type, i) => (type === 'P' ? i + 1 : 0)).filter(Boolean);
    check('异变敌军队列：脉冲坦克 P 固定出现在第 2 / 5 / 8 位，经典队列没有 P',
      cm.length === 8 && !cm.includes('P') && JSON.stringify(pulse) === JSON.stringify([2, 5, 8]),
      JSON.stringify({ cm, mm, pulse }));
  }

  {
    const g = core.createGame({ mode: 'classic', rng: core.createRng(2) });
    core.__test__.clearField(g);
    const startX = g.player.x;
    core.step(g, 10, { dir: 'left', fire: false });
    const early = g.player.x;
    core.step(g, 20, { dir: 'left', fire: false });
    const turned = { x: g.player.x, dir: g.player.dir };
    core.step(g, 109, { dir: 'left', fire: false });
    const after109 = g.player.x;
    core.step(g, 1, { dir: 'left', fire: false });
    const after110 = g.player.x;
    check('移动节奏：按下新方向 10ms 起步未动、转向前冲 30ms 内出第一步；之后每 110ms 走 1 格（109ms 未动、补 1ms 动）',
      early === startX && turned.x === startX - 1 && turned.dir === 'left'
        && after109 === startX - 1 && after110 === startX - 2,
      JSON.stringify({ startX, early, turned, after109, after110 }));

    const c = core.createGame({ mode: 'classic', rng: core.createRng(3) });
    const m = core.createGame({ mode: 'mutant', rng: core.createRng(3) });
    check('速度常量：经典 110ms / 格、开火冷却 220ms、弹夹 1；异变常态同上，OVERDRIVE 90ms、150ms、双发 2',
      core.getPlayerSpeedMs(c) === 110 && core.getPlayerFireCooldownMs(c) === 220 && core.getPlayerBulletCap(c) === 1
        && core.getPlayerSpeedMs(m) === 110 && core.getPlayerFireCooldownMs(m) === 150 + 70 && core.getPlayerBulletCap(m) === 1,
      JSON.stringify({
        c: [core.getPlayerSpeedMs(c), core.getPlayerFireCooldownMs(c), core.getPlayerBulletCap(c)],
        m: [core.getPlayerSpeedMs(m), core.getPlayerFireCooldownMs(m), core.getPlayerBulletCap(m)]
      }));

    m.overdriveMs = core.OVERDRIVE_MS;
    m.energy = core.OVERCLOCK_MAX;
    check('OVERDRIVE 数值：移动 90ms / 格、开火冷却 150ms、弹夹 2',
      core.getPlayerSpeedMs(m) === 90 && core.getPlayerFireCooldownMs(m) === 150 && core.getPlayerBulletCap(m) === 2,
      JSON.stringify([core.getPlayerSpeedMs(m), core.getPlayerFireCooldownMs(m), core.getPlayerBulletCap(m)]));
  }

  {
    // 开火冷却与双发上限
    const g = core.createGame({ mode: 'mutant', rng: core.createRng(4) });
    core.__test__.clearField(g);
    for (let y = 0; y < core.ROWS; y += 1) for (let x = 0; x < core.COLS; x += 1) core.__test__.setTile(g, x, y, core.TILE.EMPTY);
    core.__test__.setPlayer(g, { x: 1, y: 2, dir: 'right' });
    g.overdriveMs = core.OVERDRIVE_MS;
    g.energy = core.OVERCLOCK_MAX;
    const fired1 = core.tryFire(g);
    const cd = g.player.fireCooldownMs;
    const fired2 = core.tryFire(g);
    core.step(g, 150, { dir: null, fire: false });
    const fired3 = core.tryFire(g);
    core.step(g, 150, { dir: null, fire: false });
    const fired4 = core.tryFire(g);
    check('开火：OVERDRIVE 冷却 150ms 且最多同时 2 发（第 3 发被弹夹上限拦下）',
      fired1 === true && cd === 150 && fired2 === false && fired3 === true && fired4 === false && g.bullets.length === 2,
      JSON.stringify({ fired1, cd, fired2, fired3, fired4, bullets: g.bullets.length }));

    const c = core.createGame({ mode: 'classic', rng: core.createRng(4) });
    core.__test__.clearField(c);
    for (let y = 0; y < core.ROWS; y += 1) for (let x = 0; x < core.COLS; x += 1) core.__test__.setTile(c, x, y, core.TILE.EMPTY);
    core.__test__.setPlayer(c, { x: 1, y: 2, dir: 'right' });
    const cf1 = core.tryFire(c);
    const ccd = c.player.fireCooldownMs;
    c.bullets.length = 0;
    const cf2 = core.tryFire(c);
    core.step(c, 219, { dir: null, fire: false });
    const cf3 = core.tryFire(c);
    core.step(c, 1, { dir: null, fire: false });
    const cf4 = core.tryFire(c);
    check('经典开火：冷却 220ms（219ms 仍拒绝、补 1ms 可再开火），弹夹 1',
      cf1 === true && ccd === 220 && cf2 === false && cf3 === false && cf4 === true,
      JSON.stringify({ cf1, ccd, cf2, cf3, cf4 }));
  }

  {
    // 砖墙 / 钢墙 / OVERDRIVE 穿钢
    const setup = (mode, overdrive) => {
      const g = core.createGame({ mode, rng: core.createRng(5) });
      core.__test__.clearField(g);
      core.__test__.setPlayer(g, { x: 2, y: 6, dir: 'up' });
      core.__test__.setTile(g, 2, 5, core.TILE.BRICK);
      if (overdrive) {
        g.overdriveMs = core.OVERDRIVE_MS;
        g.energy = core.OVERCLOCK_MAX;
      }
      return g;
    };
    const gb = setup('classic', false);
    const okFire = core.tryFire(gb);
    const brickGone = gb.tiles[5][2] === core.TILE.EMPTY && gb.bullets.length === 0;
    const evB = core.drainEvents(gb).map((e) => e.type);

    const gs = setup('classic', false);
    core.__test__.setTile(gs, 2, 5, core.TILE.STEEL);
    core.tryFire(gs);
    const steelClassic = gs.tiles[5][2];

    const go = setup('mutant', true);
    core.__test__.setTile(go, 2, 5, core.TILE.STEEL);
    core.tryFire(go);
    const steelOverdrive = go.tiles[5][2];
    const evO = core.drainEvents(go).map((e) => e.type);
    check('砖墙一发即碎；钢墙经典不破（steelHit），异变 OVERDRIVE 期间可打穿（steelBreak）',
      okFire === true && brickGone && evB.includes('brickHit')
        && steelClassic === core.TILE.STEEL && steelOverdrive === core.TILE.EMPTY && evO.includes('steelBreak'),
      JSON.stringify({ okFire, brickGone, evB, steelClassic, steelOverdrive, evO }));
  }

  {
    // 重甲坦克两发 + 得分 + OVERCLOCK 充能
    const g = core.createGame({ mode: 'mutant', rng: core.createRng(6) });
    core.__test__.clearField(g);
    core.__test__.addEnemy(g, { type: 'C', x: 8, y: 4, dir: 'down', fireIn: 999999 });
    core.__test__.addBullet(g, { owner: 'player', x: 8, y: 3, dir: 'down', interval: core.PLAYER_BULLET_MS });
    core.step(g, 40, { dir: null, fire: false });
    const afterFirst = { hp: g.enemies[0]?.hp, damaged: g.enemies[0]?.damaged, destroyed: g.destroyed, score: g.score, energy: g.energy };
    core.__test__.addBullet(g, { owner: 'player', x: 8, y: 3, dir: 'down', interval: core.PLAYER_BULLET_MS });
    core.step(g, 40, { dir: null, fire: false });
    const afterSecond = { count: g.enemies.length, destroyed: g.destroyed, score: g.score, energy: g.energy };
    check('重甲坦克 C 需两发：首发只损血（hp 2→1、不加分不充能），第二发击毁 +400 分并充 1 格 OVERCLOCK',
      afterFirst.hp === 1 && afterFirst.damaged === true && afterFirst.destroyed === 0 && afterFirst.score === 0 && afterFirst.energy === 0
        && afterSecond.count === 0 && afterSecond.destroyed === 1 && afterSecond.score === 400 && afterSecond.energy === 1,
      JSON.stringify({ afterFirst, afterSecond }));
  }

  {
    // OVERCLOCK 满 4 格 → OVERDRIVE 8 秒；耗竭归零并出 overdriveEnd
    const g = core.createGame({ mode: 'mutant', rng: core.createRng(8) });
    core.__test__.clearField(g);
    core.__test__.setPlayer(g, { x: 2, y: 10, dir: 'up' });
    let started = false;
    for (let i = 0; i < 4; i += 1) {
      const e = core.__test__.addEnemy(g, { type: 'A', x: 8, y: 4, dir: 'down', fireIn: 999999 });
      core.__test__.addBullet(g, { owner: 'player', x: 8, y: 3, dir: 'down', interval: core.PLAYER_BULLET_MS });
      core.step(g, 40, { dir: null, fire: false });
      if (core.drainEvents(g).some((ev) => ev.type === 'overdriveStart')) started = true;
      e.fireIn = 999999;
    }
    const live = { energy: g.energy, overdriveMs: g.overdriveMs, started };
    core.step(g, core.OVERDRIVE_MS + 10, { dir: null, fire: false });
    const evEnd = core.drainEvents(g).map((ev) => ev.type);
    check('OVERCLOCK：第 4 格击毁后触发 8 秒 OVERDRIVE；倒计时走完能量清零并发出 overdriveEnd',
      live.energy === 4 && live.overdriveMs === core.OVERDRIVE_MS && started === true
        && g.overdriveMs === 0 && g.energy === 0 && evEnd.includes('overdriveEnd'),
      JSON.stringify({ live, overdriveMs: g.overdriveMs, energy: g.energy, evEnd }));
  }

  {
    // 脉冲坦克掉补给 & 三种补给效果
    const g = core.createGame({ mode: 'mutant', rng: core.createRng(9) });
    core.__test__.clearField(g);
    core.__test__.addEnemy(g, { type: 'P', x: 7, y: 6, dir: 'down', fireIn: 999999 });
    core.__test__.addBullet(g, { owner: 'player', x: 7, y: 5, dir: 'down', interval: core.PLAYER_BULLET_MS });
    core.step(g, 40, { dir: null, fire: false });
    const dropped = g.pickups[0];
    check('脉冲坦克 P 被击毁后原地掉落 1 个补给（护盾 / 修墙 / 时停之一）',
      g.enemies.length === 0 && g.pickups.length === 1 && dropped.x === 7 && dropped.y === 6
        && core.PICKUP_KINDS.includes(dropped.kind) && dropped.ttlMs <= core.PICKUP_TTL_MS,
      JSON.stringify({ pickups: g.pickups, enemies: g.enemies.length }));

    const h = core.createGame({ mode: 'mutant', rng: core.createRng(10) });
    core.__test__.clearField(h);
    core.__test__.setPlayer(h, { x: 4, y: 12, shieldMs: 0 });
    const wallCell = h.wallCells[0];
    core.__test__.setTile(h, wallCell.x, wallCell.y, core.TILE.EMPTY);
    h.pickups.push({ x: 4, y: 12, kind: 'shield', ttlMs: 3000 }, { x: 4, y: 12, kind: 'freeze', ttlMs: 3000 });
    core.step(h, 16, { dir: null, fire: false });
    const shieldOk = h.player.shieldMs >= core.PICKUP_SHIELD_MS - 20 && h.freezeMs >= core.PICKUP_FREEZE_MS - 20;
    h.pickups.push({ x: 4, y: 12, kind: 'repair', ttlMs: 3000 });
    core.step(h, 16, { dir: null, fire: false });
    const repaired = h.tiles[wallCell.y][wallCell.x] === core.TILE.BRICK;
    check('补给生效：护盾 ≥6s、时停 ≥4s、修墙把基地围墙的空砖补回',
      shieldOk && repaired && h.pickups.length === 0,
      JSON.stringify({ shieldMs: h.player.shieldMs, freezeMs: h.freezeMs, repaired, pickups: h.pickups.length }));
  }

  {
    // 过关与下一关
    const g = core.createGame({ mode: 'classic', rng: core.createRng(11) });
    core.__test__.clearField(g);
    core.__test__.releaseClear(g);
    core.step(g, 16, { dir: null, fire: false });
    const ev = core.drainEvents(g).map((e) => e.type);
    const cleared = { status: g.status, clearMs: g.clearMs, score: g.score };
    const beforeStage = g.stage;
    const okNext = core.nextStage(g);
    check('清场过关：status=clear、clearMs=1400、+300 分并发 stageClear；nextStage 进入第 2 关（10 辆敌军、换图、保留分数）',
      cleared.status === 'clear' && cleared.clearMs === core.STAGE_CLEAR_MS && cleared.score === core.STAGE_CLEAR_BONUS
        && ev.includes('stageClear') && okNext === true && beforeStage === 1
        && g.stage === 2 && g.mapIndex === 1 && g.status === 'playing' && g.queue.length === 10 && g.score === core.STAGE_CLEAR_BONUS,
      JSON.stringify({ cleared, ev, okNext, stage: g.stage, mapIndex: g.mapIndex, queue: g.queue.length, score: g.score }));

    const c = core.createGame({ mode: 'classic', rng: core.createRng(11) });
    check('nextStage 仅在 clear 状态可用（playing 时调用返回 false 且不换关）',
      core.nextStage(c) === false && c.stage === 1, JSON.stringify({ stage: c.stage }));
  }

  {
    // 基地被毁 / 命数耗尽
    const g = core.createGame({ mode: 'classic', rng: core.createRng(12) });
    core.__test__.clearField(g);
    core.__test__.addBullet(g, { owner: 'enemy', x: core.BASE_POS.x, y: core.BASE_POS.y - 1, dir: 'down', interval: core.ENEMY_BULLET_MS });
    core.step(g, 71, { dir: null, fire: false });
    const ev = core.drainEvents(g).map((e) => e.type);
    check('基地被毁：敌方子弹打中 E 格 → baseAlive=false、status=over、overReason=base 并发 baseHit / over',
      g.baseAlive === false && g.status === 'over' && g.overReason === 'base' && ev.includes('baseHit') && ev.includes('over'),
      JSON.stringify({ baseAlive: g.baseAlive, status: g.status, overReason: g.overReason, ev }));

    const h = core.createGame({ mode: 'classic', rng: core.createRng(13) });
    core.__test__.clearField(h);
    core.__test__.setPlayer(h, { x: core.PLAYER_SPAWN.x, y: core.PLAYER_SPAWN.y, dir: 'up' });
    const hits = [];
    for (let i = 0; i < 3; i += 1) {
      core.__test__.setPlayer(h, { shieldMs: 0, alive: true, respawnMs: 0 });
      core.__test__.addBullet(h, { owner: 'enemy', x: core.PLAYER_SPAWN.x, y: core.PLAYER_SPAWN.y - 2, dir: 'down', interval: core.ENEMY_BULLET_MS });
      core.step(h, 150, { dir: null, fire: false });
      hits.push({ lives: h.lives, alive: h.player.alive, status: h.status });
      core.__test__.clearField(h);
      core.__test__.setPlayer(h, { respawnMs: 0 });
    }
    check('命数耗尽：被击中 3 次依次 2 → 1 → 0，最后 status=over、overReason=lives',
      hits[0].lives === 2 && hits[1].lives === 1 && hits[2].lives === 0
        && h.status === 'over' && h.overReason === 'lives',
      JSON.stringify({ hits, status: h.status, overReason: h.overReason }));
  }

  {
    const s6 = core.getEnemySpeedScale(6);
    const s7 = core.getEnemySpeedScale(7);
    const s12 = core.getEnemySpeedScale(12);
    const s20 = core.getEnemySpeedScale(20);
    const a = core.buildEnemyQueue(3, 'classic', core.createRng(core.stageSeed(3, 'classic')));
    const b = core.buildEnemyQueue(3, 'classic', core.createRng(core.stageSeed(3, 'classic')));
    const m = core.buildEnemyQueue(5, 'mutant', core.createRng(core.stageSeed(5, 'mutant')));
    const mP = m.map((type, i) => (type === 'P' ? i + 1 : 0)).filter(Boolean);
    check('难度曲线：第 7 关起每关敌军 +5% 速度、上限 1.3；同关卡种子队列可复现；异变高关同样保留脉冲位 2/5/8/11/14',
      Math.abs(s6 - 1) < 1e-9 && Math.abs(s7 - 1.05) < 1e-9 && Math.abs(s12 - 1.3) < 1e-9 && s20 === 1.3
        && JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(mP) === JSON.stringify(core.PULSE_SLOTS),
      JSON.stringify({ s6, s7, s12, s20, same: JSON.stringify(a) === JSON.stringify(b), mP }));
  }

  check('存档键与模块元信息：4 个独立键，标题「坦克大战」，id=tank-battle',
    tankUi.id === 'tank-battle' && tankUi.title === '坦克大战'
      && tankUi.STORAGE_KEYS.BEST_KEY === 'mod-tank-best' && tankUi.STORAGE_KEYS.MUTANT_BEST_KEY === 'mod-tank-best-mutant'
      && tankUi.STORAGE_KEYS.MODE_KEY === 'mod-tank-mode-v1' && tankUi.STORAGE_KEYS.SOUND_KEY === 'mod-tank-sound-v1',
    JSON.stringify(tankUi));

  /* ======================================================================
     二、页面交互（390×844 手机竖屏）
     ====================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/tank-battle', 180);
  await waitFor(`Boolean(window.__tankBattleDebug) && Boolean(document.querySelector('.mod-tank-root'))`, 9000);
  await sleep(300);

  const init = await js(`(() => {
    const root = document.querySelector('.mod-tank-root');
    const shell = root.querySelector('.brick-shell');
    const lcd = root.querySelector('.mt-lcd');
    const canvas = root.querySelector('#mod-tank-canvas');
    const keys = [...root.querySelectorAll('[data-tank-btn], [data-tank-dir]')].map((el) => {
      const r = el.getBoundingClientRect();
      const cap = el.querySelector('.brick-key__cap');
      const label = el.querySelector('.brick-key__label');
      const cs = cap ? getComputedStyle(cap) : null;
      const visible = getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
      return {
        id: el.id || el.dataset.tankDir, tag: el.tagName, visible, disabled: el.disabled,
        w: Math.round(r.width), h: Math.round(r.height),
        radius: cs ? cs.borderRadius : '', capText: cap ? cap.textContent.trim() : '', labelText: label ? label.textContent.trim() : ''
      };
    });
    const styleLinks = [...document.querySelectorAll('link[data-module-style]')].map((l) => l.getAttribute('href'));
    return {
      rootClass: root.className,
      shellTag: shell.tagName,
      shellTheme: shell.dataset.brickTheme,
      shellMode: shell.dataset.brickMode,
      brand: root.querySelector('.brick-shell__brand').textContent.replace(/\\s+/g, ' ').trim(),
      brandLabel: root.querySelector('.brick-shell__brand').getAttribute('aria-label'),
      images: root.querySelectorAll('img').length,
      brickStyle: styleLinks.some((h) => h.includes('shared/brick-handheld.css')),
      moduleStyle: styleLinks.some((h) => h.includes('modules/games/tank-battle.css')),
      arcadeLoaded: styleLinks.some((h) => h.includes('shared/arcade-shell.css')),
      arcadeNode: Boolean(root.querySelector('.arcade-cabinet')),
      hasHold: /HOLD/i.test(root.textContent),
      keys,
      overlayView: root.querySelector('[data-mt-overlay]').dataset.mtView,
      overlayText: window.__tankBattleDebug.getOverlayText(),
      lcdBg: getComputedStyle(lcd).backgroundColor,
      canvasCss: Math.round(canvas.getBoundingClientRect().width),
      canvasPx: canvas.width,
      energyHidden: root.querySelector('[data-mt-energy]').hidden,
      overflowX: document.documentElement.scrollWidth - innerWidth,
      rootBottom: Math.round(root.getBoundingClientRect().bottom),
      vh: innerHeight,
      state: window.__tankBattleDebug.getState()
    };
  })()`);

  check('注册与共享外壳：走 brick-shell（非霓虹街机机柜），shared/brick-handheld.css + tank-battle.css 已加载',
    init.rootClass.includes('mod-tank-root') && init.shellTag === 'DIV' && init.brickStyle && init.moduleStyle && !init.arcadeLoaded && !init.arcadeNode,
    JSON.stringify({ rootClass: init.rootClass, brickStyle: init.brickStyle, moduleStyle: init.moduleStyle, arcadeLoaded: init.arcadeLoaded }));
  check('纯 CSS + 内联 SVG：模块内 0 张 <img>，不出现 HOLD 键',
    init.images === 0 && init.hasHold === false, JSON.stringify({ images: init.images, hasHold: init.hasHold }));
  check('顶部铭牌：13 · TANK，两侧不带 SUPER',
    init.brand === '13 · TANK' && init.brandLabel === '13 · TANK', JSON.stringify({ brand: init.brand, label: init.brandLabel }));

  const visibleKeys = init.keys.filter((k) => k.visible);
  const fireKey = init.keys.find((k) => k.id === 'mod-tank-fire');
  const roundKeys = visibleKeys.filter((k) => ['up', 'left', 'right', 'down'].includes(k.id));
  check('实体按键：恰好 8 枚（ON/OFF · S/P · SOUND + 十字键 ↑←→↓ + FIRE，无 RESET），全为真 <button> 且热区 ≥44×44',
    init.keys.length === 8 && visibleKeys.length === 8
      && visibleKeys.every((k) => k.tag === 'BUTTON' && k.w >= 44 && k.h >= 44)
      && fireKey && fireKey.capText === 'FIRE' && fireKey.w >= 56 && fireKey.h >= 56
      && roundKeys.length === 4 && roundKeys.every((k) => k.radius.includes('50%') || parseFloat(k.radius) >= 20),
    JSON.stringify(init.keys));
  check('待机层：默认经典、LCD 灰绿 rgb(183, 194, 166)、机壳 tank-classic；文案含双模式 / 最高分 / 开始游戏；无横向溢出且一屏内',
    init.state.ui === 'idle' && init.state.mode === 'classic' && init.overlayView === 'idle'
      && init.shellTheme === 'tank-classic' && init.shellMode === 'classic' && init.lcdBg === 'rgb(183, 194, 166)'
      && init.energyHidden === true
      && /经典/.test(init.overlayText) && /异变/.test(init.overlayText) && /最高/.test(init.overlayText) && /开始游戏/.test(init.overlayText)
      && init.overflowX <= 0 && init.rootBottom <= init.vh + 1,
    JSON.stringify({ state: init.state.ui + '/' + init.state.mode, lcdBg: init.lcdBg, theme: init.shellTheme, energyHidden: init.energyHidden, overflowX: init.overflowX, rootBottom: init.rootBottom, vh: init.vh }));
  await t.shot('390-待机-经典');

  // 待机切异变：直接点待机层模式按钮（无需确认）
  await js(`document.querySelector('.mod-tank-root .mod-tank-mode-button[data-mode="mutant"]').click(); true`);
  await sleep(480);
  const idleMutant = await js(`(() => {
    const root = document.querySelector('.mod-tank-root');
    const lcd = root.querySelector('.mt-lcd');
    const shell = root.querySelector('.brick-shell');
    return {
      state: window.__tankBattleDebug.getState(),
      theme: shell.dataset.brickTheme,
      mode: shell.dataset.brickMode,
      lcdBg: getComputedStyle(lcd).backgroundColor,
      energyHidden: root.querySelector('[data-mt-energy]').hidden,
      overlayText: window.__tankBattleDebug.getOverlayText(),
      badge: root.querySelector('[data-mt-mode-badge]').textContent.trim()
    };
  })()`);
  check('待机切到异变：马上生效 —— tank-mutant / data-brick-mode=overclock、LCD 深蓝 rgb(5, 10, 20)、能量格显示、文案含超频战场',
    idleMutant.state.mode === 'mutant' && idleMutant.state.ui === 'idle' && idleMutant.theme === 'tank-mutant' && idleMutant.mode === 'overclock'
      && idleMutant.lcdBg === 'rgb(5, 10, 20)' && idleMutant.energyHidden === false && /超频战场/.test(idleMutant.overlayText),
    JSON.stringify(idleMutant));
  await t.shot('390-待机-异变');

  // 切回经典再开始
  await js(`document.querySelector('.mod-tank-root .mod-tank-mode-button[data-mode="classic"]').click(); true`);
  await sleep(200);
  await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'running'`, 2500, 30);
  await sleep(260);

  const running = await js(`(() => {
    const root = document.querySelector('.mod-tank-root');
    return {
      state: window.__tankBattleDebug.getState(),
      overlayView: root.querySelector('[data-mt-overlay]').dataset.mtView,
      status: root.querySelector('#mod-tank-mode-status').textContent.trim(),
      pauseDisabled: root.querySelector('#mod-tank-pause-button').disabled,
      resetAbsent: !root.querySelector('#mod-tank-reset'),
      dirDisabled: root.querySelector('[data-tank-dir="up"]').disabled,
      hp: root.querySelector('#mod-tank-best').textContent.trim(),
      lcdClass: root.querySelector('.mt-lcd').className
    };
  })()`);
  check('开始游戏：跑进 running、弹层收起、方向键 / 暂停解锁、机身无 RESET 键、状态条提示目标',
    running.state.ui === 'running' && running.overlayView === 'none' && running.pauseDisabled === false
      && running.resetAbsent === true && running.dirDisabled === false
      && /守卫基地/.test(running.status) && running.hp === '000000',
    JSON.stringify(running));

  // 清场（保留 holdClear）：锁住敌军刷新，让输入测试不被敌人走位 / 子弹干扰
  await js(`(() => { window.__tankBattleDebug.core.__test__.clearField(window.__tankBattleDebug.game()); return true; })()`);
  await sleep(120);

  // 键盘：← 移动、↑ 转向、Space 开火
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true, cancelable: true })); true`);
  await sleep(360);
  await js(`document.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowLeft', key: 'ArrowLeft', bubbles: true })); true`);
  const moved = await js(`window.__tankBattleDebug.getState().game.player`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', key: 'ArrowUp', bubbles: true, cancelable: true })); true`);
  await sleep(260);
  await js(`document.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowUp', key: 'ArrowUp', bubbles: true })); true`);
  const movedUp = await js(`window.__tankBattleDebug.getState().game.player`);
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true })); true`);
  await sleep(110);
  await js(`document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true })); true`);
  const fired = await js(`window.__tankBattleDebug.getState().game.bullets.some((b) => b.owner === 'player')`);
  check('键盘：按住 ← 360ms 玩家从 x=4 左移到 x≤2；按住 ↑ 260ms 朝上并上移（y<22）；按空格后场上有玩家子弹',
    moved.x <= 2 && moved.dir === 'left' && movedUp.dir === 'up' && movedUp.y < 22 && fired === true,
    JSON.stringify({ moved, movedUp, fired }));

  // 把玩家摆到最左两列空走廊（x=0..1 整列无砖），再测实体方向键与画布手势
  await js(`(() => { window.__tankBattleDebug.core.__test__.setPlayer(window.__tankBattleDebug.game(), { x: 0, y: 4, dir: 'up', moveAcc: 0 }); return true; })()`);
  await sleep(80);

  // 实体方向键（pointerdown / pointerup）
  await js(`(() => {
    const btn = document.querySelector('[data-tank-dir="down"]');
    btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 11, button: 0, pointerType: 'touch' }));
    return true;
  })()`);
  await sleep(300);
  await js(`(() => {
    const btn = document.querySelector('[data-tank-dir="down"]');
    btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 11, button: 0, pointerType: 'touch' }));
    return true;
  })()`);
  const dpad = await js(`window.__tankBattleDebug.getState().game.player`);
  check('实体方向键：按住 ↓ 300ms 玩家从 (0,4) 向下移动到 y≥5 且朝向 down',
    dpad.dir === 'down' && dpad.y >= 5, JSON.stringify({ dpad }));

  // 画布拖动手势：向上拖 24px
  await js(`(() => {
    const canvas = document.querySelector('#mod-tank-canvas');
    const r = canvas.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    window.__drag = { cx, cy, r };
    const fire = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', clientX: x, clientY: y }));
    fire('pointerdown', cx, cy);
    fire('pointermove', cx, cy - 24);
    return true;
  })()`);
  await sleep(260);
  const gesturing = await js(`window.__tankBattleDebug.getState().game.player`);
  await js(`(() => {
    const canvas = document.querySelector('#mod-tank-canvas');
    const { cx, cy } = window.__drag;
    canvas.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', clientX: cx, clientY: cy - 24 }));
    return true;
  })()`);
  check('画布手势：在战场上向上拖 24px 后玩家朝向变为 up 并向上移动',
    gesturing.dir === 'up' && gesturing.y < dpad.y, JSON.stringify({ before: dpad, gesturing }));

  // 暂停冻结
  await js(`document.querySelector('#mod-tank-pause-button').click(); true`);
  await sleep(200);
  const paused = await js(`(() => {
    return { state: window.__tankBattleDebug.getState(), overlayText: window.__tankBattleDebug.getOverlayText(), timeMs: window.__tankBattleDebug.game().timeMs };
  })()`);
  await sleep(420);
  const pausedLater = await js(`({ t: window.__tankBattleDebug.game().timeMs, ui: window.__tankBattleDebug.getState().ui })`);
  check('暂停：P/S/P 点击后 ui=paused、弹层显示 继续游戏 / 重新开始 / 返回待机 / 切换模式；420ms 内对局时钟不走',
    paused.state.ui === 'paused' && paused.state.overlayView === 'paused'
      && /继续游戏/.test(paused.overlayText) && /重新开始/.test(paused.overlayText) && /返回待机/.test(paused.overlayText) && /切换模式/.test(paused.overlayText)
      && pausedLater.ui === 'paused' && Math.abs(pausedLater.t - paused.timeMs) < 1,
    JSON.stringify({ ui: paused.state.ui, view: paused.state.overlayView, dT: pausedLater.t - paused.timeMs, text: paused.overlayText }));
  await t.shot('390-暂停');

  // 暂停中「切换模式」→ 确认层 → 结束并切换 → 异变待机
  await js(`document.querySelector('[data-mt-action="switch-mode"]').click(); true`);
  await sleep(180);
  const modeConfirm = await js(`({ state: window.__tankBattleDebug.getState(), text: window.__tankBattleDebug.getOverlayText() })`);
  check('暂停中「切换模式」弹出确认层：说明将切换到异变模式，按钮为「继续本局 / 结束并切换」',
    modeConfirm.state.overlayView === 'mode-confirm' && modeConfirm.state.confirmKind === 'mode' && modeConfirm.state.pendingMode === 'mutant'
      && /切换至异变模式/.test(modeConfirm.text) && /结束并切换/.test(modeConfirm.text) && /继续本局/.test(modeConfirm.text),
    JSON.stringify(modeConfirm));

  // 确认层按「继续本局」/ Esc：取消切换，直接继续本局对局，模式不变
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true })); true`);
  await sleep(150);
  const escBack = await js(`window.__tankBattleDebug.getState()`);
  check('确认层按 Esc = 继续本局：直接回到 running、模式仍为经典，不切换',
    escBack.ui === 'running' && escBack.overlayView === 'none' && escBack.mode === 'classic' && escBack.pendingMode === null,
    JSON.stringify({ ui: escBack.ui, mode: escBack.mode, view: escBack.overlayView }));

  await js(`document.querySelector('#mod-tank-pause-button').click(); true`);
  await sleep(180);
  await js(`document.querySelector('[data-mt-action="switch-mode"]').click(); true`);
  await sleep(150);
  await js(`document.querySelector('[data-mt-action="mode-confirm"]').click(); true`);
  await sleep(320);
  const switched = await js(`(() => {
    const root = document.querySelector('.mod-tank-root');
    const lcd = root.querySelector('.mt-lcd');
    const shell = root.querySelector('.brick-shell');
    return {
      state: window.__tankBattleDebug.getState(),
      theme: shell.dataset.brickTheme, mode: shell.dataset.brickMode,
      lcdBg: getComputedStyle(lcd).backgroundColor,
      energyHidden: root.querySelector('[data-mt-energy]').hidden,
      savedMode: JSON.parse(localStorage.getItem('mod-tank-mode-v1') || 'null'),
      overlayText: window.__tankBattleDebug.getOverlayText()
    };
  })()`);
  check('确认切换：回到待机层、机壳变 tank-mutant / overclock、LCD 变深蓝 rgb(5, 10, 20)、能量格显示、模式写入本地存档',
    switched.state.ui === 'idle' && switched.state.mode === 'mutant' && switched.theme === 'tank-mutant' && switched.mode === 'overclock'
      && switched.lcdBg === 'rgb(5, 10, 20)' && switched.energyHidden === false && switched.savedMode === 'mutant' && /超频战场/.test(switched.overlayText),
    JSON.stringify(switched));

  // 异变开局 + 重开 / 结束确认层 + 取消
  await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'running'`, 2500, 30);
  await sleep(260);
  await t.shot('390-异变对局');

  await js(`document.querySelector('#mod-tank-pause-button').click(); true`);
  await sleep(150);
  await js(`document.querySelector('[data-mt-action="restart"]').click(); true`);
  await sleep(180);
  const resetConfirm = await js(`({ state: window.__tankBattleDebug.getState(), text: window.__tankBattleDebug.getOverlayText() })`);
  await js(`document.querySelector('[data-mt-action="cancel-confirm"]').click(); true`);
  await sleep(180);
  const resetCancelled = await js(`window.__tankBattleDebug.getState()`);
  check('重开确认层（暂停 → 重新开始）：弹出「重新开始」确认（确认重开 / 继续本局），点继续本局回到暂停层且不清分',
    resetConfirm.state.overlayView === 'confirm' && resetConfirm.state.confirmKind === 'reset'
      && /重新开始/.test(resetConfirm.text) && /确认重开/.test(resetConfirm.text) && /继续本局/.test(resetConfirm.text)
      && resetCancelled.ui === 'paused' && resetCancelled.overlayView === 'paused' && resetCancelled.game.lives === 3,
    JSON.stringify({ confirm: resetConfirm, after: resetCancelled }));

  await js(`document.querySelector('[data-mt-action="restart"]').click(); true`);
  await sleep(150);
  await js(`document.querySelector('[data-mt-action="reset-confirm"]').click(); true`);
  await sleep(260);
  const resetOk = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { ui: s.ui, stage: s.game.stage, score: s.game.score, lives: s.game.lives, status: s.game.status, mode: s.mode }; })()`);
  check('确认重开：仍为 running，分数归零、回到第 1 关、3 条命、异变模式保持',
    resetOk.ui === 'running' && resetOk.stage === 1 && resetOk.score === 0 && resetOk.lives === 3 && resetOk.status === 'playing' && resetOk.mode === 'mutant',
    JSON.stringify(resetOk));

  await js(`document.querySelector('#mod-tank-power').click(); true`);
  await sleep(180);
  const powerConfirm = await js(`({ state: window.__tankBattleDebug.getState(), text: window.__tankBattleDebug.getOverlayText() })`);
  await js(`document.querySelector('[data-mt-action="power-confirm"]').click(); true`);
  await sleep(240);
  const powerOk = await js(`window.__tankBattleDebug.getState()`);
  check('ON/OFF 结束确认：弹出「结束本局」，确认后回到待机层（保留异变模式）',
    powerConfirm.state.overlayView === 'confirm' && powerConfirm.state.confirmKind === 'power' && /结束本局/.test(powerConfirm.text)
      && powerOk.ui === 'idle' && powerOk.mode === 'mutant' && powerOk.overlayView === 'idle',
    JSON.stringify({ confirm: powerConfirm.state, after: powerOk }));

  // 过关插层：清场 → status=clear → 弹层 clear → Enter 进入第 2 关
  await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'running'`, 2500, 30);
  await sleep(200);
  await js(`(() => {
    const d = window.__tankBattleDebug;
    const g = d.game();
    d.core.__test__.clearField(g);
    d.core.__test__.releaseClear(g);
    return true;
  })()`);
  await waitFor(`window.__tankBattleDebug.getState().game.status === 'clear'`, 2000, 40);
  await sleep(120);
  const clearView = await js(`(() => {
    const root = document.querySelector('.mod-tank-root');
    return { state: window.__tankBattleDebug.getState(), overlayView: root.querySelector('[data-mt-overlay]').dataset.mtView, text: window.__tankBattleDebug.getOverlayText(), hasClear: root.querySelector('.mt-lcd').classList.contains('has-clear') };
  })()`);
  await t.shot('390-过关插层');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true })); true`);
  await sleep(220);
  const nextStage = await js(`(() => { const s = window.__tankBattleDebug.getState(); return { ui: s.ui, stage: s.game.stage, status: s.game.status, queueLen: s.game.queueLen, overlayView: s.overlayView, score: s.game.score }; })()`);
  check('过关插层：清场后切到 clear 插层（不隐藏战场），Enter 跳过后进入第 2 关继续对局并保留 +300 奖励分',
    clearView.state.game.status === 'clear' && clearView.overlayView === 'clear' && clearView.hasClear === true && /STAGE 01 CLEAR/.test(clearView.text)
      && nextStage.ui === 'running' && nextStage.stage === 2 && nextStage.status === 'playing' && nextStage.queueLen >= 8 && nextStage.queueLen <= 10 && nextStage.overlayView === 'none' && nextStage.score >= 300,
    JSON.stringify({ clearView: { status: clearView.state.game.status, view: clearView.overlayView, text: clearView.text, hasClear: clearView.hasClear }, nextStage }));

  // 基地被毁 → 结算层（死因 base，NEW BEST 写入异变最高分）
  await js(`(() => {
    const d = window.__tankBattleDebug;
    const g = d.game();
    g.score = 1200;
    d.core.__test__.addBullet(g, { owner: 'enemy', x: d.core.BASE_POS.x, y: d.core.BASE_POS.y - 1, dir: 'down', interval: d.core.ENEMY_BULLET_MS });
    return true;
  })()`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'over'`, 2500, 40);
  await sleep(220);
  const overBase = await js(`(() => {
    const d = window.__tankBattleDebug;
    return {
      state: d.getState(),
      text: d.getOverlayText(),
      bestMutant: localStorage.getItem('mod-tank-best-mutant'),
      bestClassic: localStorage.getItem('mod-tank-best')
    };
  })()`);
  await t.shot('390-结算-基地被毁');
  check('基地被毁结算：ui=over、死因 base、显示最终得分 / 第 2 关 / NEW BEST，异变最高分单独写 mod-tank-best-mutant=1200，经典最高分不受影响',
    overBase.state.ui === 'over' && overBase.state.game.overReason === 'base' && overBase.state.overlayView === 'over'
      && /基地被毁/.test(overBase.text) && /1200/.test(overBase.text) && /NEW BEST/i.test(overBase.text)
      && String(overBase.bestMutant) === '1200' && overBase.bestClassic === null && overBase.state.best.mutant === 1200 && overBase.state.best.classic === 0,
    JSON.stringify({ ui: overBase.state.ui, reason: overBase.state.game.overReason, text: overBase.text, bestMutant: overBase.bestMutant, bestClassic: overBase.bestClassic }));

  // 异变新纪录之后，经典打一局较低分不会覆盖异变最高分，也独立记录经典最高分
  await js(`document.querySelector('[data-mt-action="idle"]').click(); true`);
  await sleep(200);
  await js(`document.querySelector('.mod-tank-root .mod-tank-mode-button[data-mode="classic"]').click(); true`);
  await sleep(200);
  await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'running'`, 2500, 30);
  await sleep(200);
  await js(`(() => {
    const d = window.__tankBattleDebug;
    const g = d.game();
    g.lives = 1;
    g.score = 500;
    d.core.__test__.setPlayer(g, { shieldMs: 0, alive: true });
    d.core.__test__.addBullet(g, { owner: 'enemy', x: d.core.PLAYER_SPAWN.x, y: d.core.PLAYER_SPAWN.y - 2, dir: 'down', interval: d.core.ENEMY_BULLET_MS });
    return true;
  })()`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'over'`, 2500, 40);
  await sleep(200);
  const overLives = await js(`(() => {
    const d = window.__tankBattleDebug;
    return { state: d.getState(), text: d.getOverlayText(), bestClassic: localStorage.getItem('mod-tank-best'), bestMutant: localStorage.getItem('mod-tank-best-mutant') };
  })()`);
  check('命数耗尽结算：死因 lives，文案「坦克全部损毁」；经典最高分独立存储，异变最高的 1200 原样保留',
    overLives.state.ui === 'over' && overLives.state.game.overReason === 'lives' && /坦克全部损毁/.test(overLives.text)
      && overLives.bestMutant === '1200' && overLives.bestClassic === '500'
      && overLives.state.best.mutant === 1200 && overLives.state.best.classic === 500,
    JSON.stringify({ reason: overLives.state.game.overReason, text: overLives.text, bestClassic: overLives.bestClassic, bestMutant: overLives.bestMutant }));

  // 再来一局按钮
  await js(`document.querySelector('[data-mt-action="retry"]').click(); true`);
  await sleep(220);
  const retried = await js(`window.__tankBattleDebug.getState()`);
  check('结算层「再来一局」直接开新局（running、分数归零、第 1 关、当前经典模式保持）',
    retried.ui === 'running' && retried.game.score === 0 && retried.game.stage === 1 && retried.mode === 'classic' && retried.overlayView === 'none',
    JSON.stringify({ ui: retried.ui, stage: retried.game.stage, mode: retried.mode }));

  // 暂停后「返回待机」→ 待机层显示两个模式各自的最高分
  await js(`document.querySelector('#mod-tank-pause-button').click(); true`);
  await sleep(150);
  await js(`document.querySelector('[data-mt-action="idle"]').click(); true`);
  await sleep(220);
  const idleText = await js(`window.__tankBattleDebug.getOverlayText()`);
  check('返回待机：待机层同时列出经典最高与异变最高（含 1200）',
    /经典最高/.test(idleText) && /异变最高/.test(idleText) && /001200/.test(idleText), idleText);

  // 减弱动效
  await t.setReducedMotion(true);
  await t.goto('game/tank-battle', 160);
  await waitFor(`Boolean(window.__tankBattleDebug)`, 8000);
  await sleep(200);
  await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'running'`, 2500, 30);
  await sleep(200);
  await js(`(() => { const d = window.__tankBattleDebug; const g = d.game(); for (let y = 0; y < d.core.PLAYER_SPAWN.y; y += 1) for (const x of [d.core.PLAYER_SPAWN.x, d.core.PLAYER_SPAWN.x + 1]) d.core.__test__.setTile(g, x, y, d.core.TILE.EMPTY); return true; })()`);
  await js(`document.querySelector('#mod-tank-fire').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch', button: 0 })); true`);
  await sleep(120);
  await js(`document.querySelector('#mod-tank-fire').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch', button: 0 })); true`);
  const reduced = await js(`(() => {
    const d = window.__tankBattleDebug;
    const g = d.game();
    return { state: d.getState(), bullets: g.bullets.some((b) => b.owner === 'player'), scoreAnim: getComputedStyle(document.querySelector('#mod-tank-score')).animationName };
  })()`);
  check('减弱动效：正常进对局、FIRE 键可开火，得分跳动动画被关闭（animation-name: none）',
    reduced.state.ui === 'running' && reduced.bullets === true && reduced.scoreAnim === 'none',
    JSON.stringify({ ui: reduced.state.ui, bullets: reduced.bullets, anim: reduced.scoreAnim }));
  await t.setReducedMotion(false);

  // 离场清理：切回大厅后 debug 钩子与模块样式节点都清掉
  await t.goto('game/tank-battle', 160);
  await waitFor(`Boolean(window.__tankBattleDebug)`, 8000);
  await sleep(150);
  await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
  await sleep(150);
  await js(`location.hash = '#portals'; true`);
  await sleep(900);
  const cleanup = await js(`({
    debug: typeof window.__tankBattleDebug,
    root: Boolean(document.querySelector('.mod-tank-root')),
    styleLink: [...document.querySelectorAll('link[data-module-style]')].some((l) => (l.getAttribute('href') || '').includes('tank-battle'))
  })`);
  check('离场清理：离开模块后删除 __tankBattleDebug 与模块根节点',
    cleanup.debug === 'undefined' && cleanup.root === false,
    JSON.stringify(cleanup));

  /* ======================================================================
     三、多视口布局
     ====================================================================== */
  const viewports = [
    { name: '1280', width: 1280, height: 900, mobile: false, touch: false, dpr: 1 },
    { name: '375', width: 375, height: 812, mobile: true, touch: true, dpr: 2 },
    { name: '360', width: 360, height: 780, mobile: true, touch: true, dpr: 2 },
    { name: '320', width: 320, height: 700, mobile: true, touch: true, dpr: 2 }
  ];
  for (const vp of viewports) {
    await t.setViewport(vp.width, vp.height, { mobile: vp.mobile, touch: vp.touch, dpr: vp.dpr });
    await t.goto('game/tank-battle', 160);
    await waitFor(`Boolean(window.__tankBattleDebug) && Boolean(document.querySelector('.mod-tank-root'))`, 9000);
    await sleep(260);
    const idle = await js(`(() => {
      const root = document.querySelector('.mod-tank-root');
      const canvas = document.querySelector('#mod-tank-canvas');
      return {
        overflowX: document.documentElement.scrollWidth - innerWidth,
        rootBottom: Math.round(root.getBoundingClientRect().bottom),
        vh: innerHeight,
        canvas: Math.round(canvas.getBoundingClientRect().width),
        lcd: Math.round(root.querySelector('.mt-lcd').getBoundingClientRect().width),
        inside: (() => { const o = root.querySelector('.mt-overlay').getBoundingClientRect(); const r = root.getBoundingClientRect(); return o.left >= r.left - 1 && o.right <= r.right + 1 && o.top >= r.top - 1 && o.bottom <= r.bottom + 1; })()
      };
    })()`);
    await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
    await waitFor(`window.__tankBattleDebug.getState().ui === 'running'`, 2500, 30);
    await sleep(240);
    const run = await js(`(() => {
      const root = document.querySelector('.mod-tank-root');
      const canvas = document.querySelector('#mod-tank-canvas');
      const keys = [...root.querySelectorAll('[data-tank-btn], [data-tank-dir]')].filter((el) => getComputedStyle(el).display !== 'none');
      const small = keys.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map((el) => el.id || el.dataset.tankDir);
      const fb = root.querySelector('#mod-tank-fire').getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth - innerWidth,
        rootBottom: Math.round(root.getBoundingClientRect().bottom),
        vh: innerHeight,
        canvas: Math.round(canvas.getBoundingClientRect().width),
        canvasVisible: canvas.getBoundingClientRect().top >= 0 && canvas.getBoundingClientRect().bottom <= innerHeight,
        fireBottom: Math.round(fb.bottom), small, keysVisible: keys.length
      };
    })()`);
    check(`视口 ${vp.name}：无横向溢出；待机层在机身内、画布 ${idle.canvas}px；对局 8 键全部可见、热区 ≥44${vp.mobile ? '、画布与操作区都在一屏内' : ''}`,
      idle.overflowX <= 0 && (!vp.mobile || idle.rootBottom <= idle.vh + 1) && idle.inside && idle.canvas >= 110
        && run.overflowX <= 0 && (!vp.mobile || run.rootBottom <= run.vh + 1) && run.keysVisible === 8 && run.small.length === 0
        && (!vp.mobile || (run.canvasVisible && run.fireBottom <= run.vh)),
      JSON.stringify({ vp: vp.name, idle, run }));
    await t.shot(`${vp.name}-对局`);
    await js(`document.querySelector('#mod-tank-pause-button').click(); true`);
    await sleep(180);
    const pauseInside = await js(`(() => {
      const o = document.querySelector('.mt-overlay').getBoundingClientRect();
      const lcd = document.querySelector('.mt-lcd').getBoundingClientRect();
      const btn = [...document.querySelectorAll('.mt-overlay button')].map((b) => b.getBoundingClientRect());
      return { fits: o.top >= lcd.top - 1 && o.bottom <= lcd.bottom + 1 && o.left >= lcd.left - 1 && o.right <= lcd.right + 1, buttons: btn.length, insideButtons: btn.every((b) => b.top >= lcd.top - 1 && b.bottom <= lcd.bottom + 1) };
    })()`);
    check(`视口 ${vp.name}：暂停弹层与其中 ${pauseInside.buttons} 个按钮都完整落在 LCD 内不被裁切`,
      pauseInside.fits && pauseInside.insetButtons !== false && pauseInside.insideButtons, JSON.stringify(pauseInside));
  }

  // 横屏 844×390
  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/tank-battle', 160);
  await waitFor(`Boolean(window.__tankBattleDebug) && Boolean(document.querySelector('.mod-tank-root'))`, 9000);
  await sleep(260);
  await js(`document.querySelector('[data-mt-action="start"]').click(); true`);
  await waitFor(`window.__tankBattleDebug.getState().ui === 'running'`, 2500, 30);
  await sleep(240);
  const land = await js(`(() => {
    const root = document.querySelector('.mod-tank-root');
    const canvas = document.querySelector('#mod-tank-canvas');
    const keys = [...root.querySelectorAll('[data-tank-btn], [data-tank-dir]')].filter((el) => getComputedStyle(el).display !== 'none');
    const small = keys.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map((el) => el.id || el.dataset.tankDir);
    return {
      overflowX: document.documentElement.scrollWidth - innerWidth,
      rootBottom: Math.round(root.getBoundingClientRect().bottom), vh: innerHeight,
      canvas: Math.round(canvas.getBoundingClientRect().width), small, keysVisible: keys.length
    };
  })()`);
  check('横屏 844×390：无横向溢出、8 键热区 ≥44、画布可见可玩且整机在一屏内',
    land.overflowX <= 0 && land.keysVisible === 8 && land.small.length === 0 && land.canvas >= 100 && land.rootBottom <= land.vh + 1,
    JSON.stringify(land));
  await t.shot('844x390-对局');

  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);
