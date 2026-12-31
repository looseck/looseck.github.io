/**
 * 糖豆玩具枪（TOYBOX_BLASTER.EXE）v7 手机端重构 + 15 点改版回归：
 * - v7：同一 368×207 世界地图，桌面横屏整图；手机竖屏 204×204 近方形 / 横屏 256×192 局部视口，
 *   相机带死区水平跟随与边界夹紧、单移动摇杆 + 自动锁屏内目标开火、舞台叠加 HUD、四视口布局验收；
 * - v6/v6.1：放大兼容模式、抽卡弹层、元素内置 CD 与反应、低帧率降级、震动与低血量红光；
 * - 规则：8 把枪、49 张补给卡（25 基础 + 24 枪械专属，含 5 张元素伤害卡 + 2 张元素反应配套卡）、7 张天使/恶魔卡、5 条羁绊 + 枪械觉醒、
 *   4 个大招、8 种 Boss 词缀、6 种新敌人、充能布丁曲线与无限波次；
 * - 桌面：图鉴、开局选大招、拾取物消失 / 传送门后子弹与伤害数字不残留、静态怪不被击退、
 *   普通子弹不穿障碍（幽灵糖也不穿）而薄荷激光穿透、泡泡蟹挡普通弹不挡激光、刺刺球反弹、
 *   双响 + 并排同时生效、满卡恢复补给、暂停看卡与图鉴、右键大招与冷却期间不充能；
 * - 手机 390×844 与 844×390、减弱动效、切游戏清理、运行期零 JS 异常。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite } from './helpers/browser.mjs';
import {
  WORLD_W, WORLD_H, PLAYER_BASE, WEAPONS, WEAPON_LIST, ENEMY_TYPES, ENEMY_UNLOCK_WAVE,
  BOSS_AFFIXES, BOSS_AFFIX_MAP, bossAffixChances, rollBossAffixes, BOSS_VARIANTS, bossVariantForWave,
  PICKUP_META, PICKUP_KINDS, CARDS, CARD_MAP, EXCLUSIVE_CARDS, SPECIAL_CARDS, SPECIAL_MAP, rollSpecialChoices,
  BONDS, BOND_MAP, bondCounts, bondStates, bondPreview, ULTS, ULT_LIST, ULT_ENERGY_PER_KILL,
  CARD_HAND_CAP, RARITIES, RARITY_ORDER, ARENA_TEMPLATES, buildArena, terrainAt, spikeIsActive,
  buildWavePlan, waveKind, waveScale, computeStats, rarityWeights, rollCardChoices, applyCardPick,
  totalCardCount, cardCapReached, cardPickValue, describeUpgrades, createRng, queryObstacleHit,
  resolveObstacleCollision, damageFor, computeAccuracy, formatTime, SUPPLY_CHARGE, chargeNeedFor,
  PORTAL, PLAYER_START, SPECIAL_CAPS, specialCapInfo, canTakeSpecial,
  CONTRACTS, CONTRACT_LIST, CHAOS_RULES, isChaosWave, rollChaosRule,
  ELEMENT_ICD, ELEMENT_META, ELEMENT_REACTIONS
} from '../modules/games/toybox-blaster-core.js';
import { PALETTE, CARD_ICON_MAPS, iconSvg } from '../modules/games/toybox-blaster-sprites.js';
import { GAMES, TOOLS } from '../data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'toybox-blaster' });
let code = 0;

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const inObstacle = (x, y, pad, obstacles, radius = 0) => obstacles.some((o) => x + radius > o.x - pad && x - radius < o.x + o.w + pad && y + radius > o.y - pad && y - radius < o.y + o.h + pad);
const sumWaves = (n) => Array.from({ length: n }, (_, i) => buildWavePlan(i + 1, createRng(1000 + i + 1)).spawns.length).reduce((a, b) => a + b, 0);

try {
  const { js, sleep, waitFor, check, setViewport, goto, setReducedMotion } = t;
  const snap = () => js(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.() || null`);
  const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  const hook = (expr) => js(`(() => { const h = document.querySelector('.mod-toybox-root').__toybox; return h.test.${expr}; })()`);
  const dispatchCanvas = (type, lx, ly, button = 0) => js(`(() => {
    const c = document.querySelector('[data-canvas]');
    const r = c.getBoundingClientRect();
    const clientX = r.left + (${lx} / ${WORLD_W}) * r.width;
    const clientY = r.top + (${ly} / ${WORLD_H}) * r.height;
    const ev = new PointerEvent(${JSON.stringify(type)}, { bubbles: true, cancelable: true, clientX, clientY, pointerId: 31, pointerType: 'mouse', button: ${button} });
    if (${JSON.stringify(type)} === 'pointerup') window.dispatchEvent(ev); else c.dispatchEvent(ev);
    return true;
  })()`);
  const tap = async (lx, ly) => {
    await dispatchCanvas('pointermove', lx, ly, 0);
    await sleep(45);
    await dispatchCanvas('pointerdown', lx, ly, 0);
    await sleep(35);
    await dispatchCanvas('pointerup', lx, ly, 0);
    await sleep(25);
  };
  // 无头环境 rAF 可能只有几 fps；射击类断言用固定步长推进游戏逻辑，避免真实时间等待导致子弹还没飞到
  const fireOnce = async (lx, ly, flight = 0.35) => {
    await dispatchCanvas('pointermove', lx, ly, 0);
    await dispatchCanvas('pointerdown', lx, ly, 0);
    await hook(`advance(${1 / 60})`);
    await dispatchCanvas('pointerup', lx, ly, 0);
    await hook(`advance(${flight})`);
  };
  const enterPlaying = async (weaponId = 'peashooter') => {
    await goto('game/toybox-blaster', 750);
    await waitFor(`Boolean(document.querySelector('.mod-toybox-root')?.__toybox)`, 8000);
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 4000);
    await click('[data-start]');
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3500);
    await js(`document.querySelectorAll('[data-weapon-id]')[0]?.click()`);
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3500);
    if (weaponId !== 'any') await hook(`startWith(${JSON.stringify(weaponId)})`);
    await sleep(60);
  };
  const skipToPortal = async () => {
    await hook('skipWave()');
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'portal'`, 3500);
  };
  const portalNext = async () => {
    await waitFor(`Boolean(document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().portal?.active)`, 5000);
    await hook('enterPortal()');
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
  };
  const findClearHorizontal = (arena, x1, x2) => {
    for (let y = 24; y <= 184; y += 7) {
      let ok = true;
      for (let x = x1; x <= x2; x += 4) if (inObstacle(x, y, 5, arena.obstacles, 4)) { ok = false; break; }
      if (ok) return y;
    }
    return null;
  };

  /* ===================== 1. 静态契约 / 纯规则 ===================== */
  const game = GAMES.find((item) => item.id === 'toybox-blaster');
  check('GAMES 收录第 8 款游戏 toybox-blaster，游戏总数已随第 9 款中的霓虹钓手上线变成 9（工具 6）',
    GAMES.length === 9 && TOOLS.length === 6 && Boolean(game) && game.order === 8,
    JSON.stringify({ games: GAMES.length, tools: TOOLS.length, game: game?.id }));

  const requiredFiles = [
    'modules/games/toybox-blaster.js', 'modules/games/toybox-blaster.css',
    'modules/games/toybox-blaster-core.js', 'modules/games/toybox-blaster-sprites.js',
    'modules/games/toybox-blaster-render.js', 'modules/games/toybox-blaster-audio.js',
    'assets/covers/toybox-blaster.svg', 'tests/toybox-blaster.test.mjs'
  ];
  const mainSource = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster.js'), 'utf8');
  const coreSource = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster-core.js'), 'utf8');
  const spritesSource = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster-sprites.js'), 'utf8');
  const renderSource = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster-render.js'), 'utf8');
  const cssSource = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster.css'), 'utf8');
  check('模块文件齐全，导出 id/title/status，cleanup 带 isInProgress/suspend/resume',
    requiredFiles.every((rel) => fs.existsSync(path.join(ROOT, rel)))
      && mainSource.includes("export const id = 'toybox-blaster'")
      && mainSource.includes("export const title = '糖豆玩具枪'")
      && /return cleanup;/.test(mainSource) && /cleanup\.isInProgress\s*=/.test(mainSource)
      && /cleanup\.suspend\s*=/.test(mainSource) && /cleanup\.resume\s*=/.test(mainSource),
    JSON.stringify(requiredFiles.filter((rel) => !fs.existsSync(path.join(ROOT, rel)))));

  const gameFiles = ['toybox-blaster.js', 'toybox-blaster-core.js', 'toybox-blaster-sprites.js', 'toybox-blaster-render.js', 'toybox-blaster-audio.js'];
  const allGameSource = gameFiles.map((name) => fs.readFileSync(path.join(ROOT, 'modules/games', name), 'utf8')).join('\n') + cssSource;
  const leakedUrls = gameFiles.filter((name) => /https?:\/\//.test(fs.readFileSync(path.join(ROOT, 'modules/games', name), 'utf8')));
  check('零外部依赖 / 无外部图片音频 / 无模糊滤镜，保持 368×207 像素舞台',
    leakedUrls.length === 0
      && !/fetch\s*\(|new Image\s*\(|new Audio\s*\(|@import|fonts\.googleapis|cdn\./i.test(allGameSource)
      && !/\.shadowBlur\s*=|\.filter\s*=|createLinearGradient|createRadialGradient|backdrop-filter/.test(renderSource + cssSource)
      && WORLD_W === 368 && WORLD_H === 207
      && /imageSmoothingEnabled = false/.test(renderSource) && /image-rendering: pixelated/.test(cssSource)
      && !/new Image\b/.test(spritesSource + renderSource),
    JSON.stringify({ leakedUrls }));

  check('24 色糖果色板 + 49 张补给卡 + 7 张天使/恶魔卡图标（8×8 像素矩阵）可生成 SVG',
    Object.keys(PALETTE).length === 24
      && CARDS.length === 49 && EXCLUSIVE_CARDS.length === 24 && SPECIAL_CARDS.length === 7
      && CARDS.every((card) => Boolean(CARD_ICON_MAPS[card.icon]))
      && SPECIAL_CARDS.every((card) => Boolean(CARD_ICON_MAPS[card.icon]))
      && ['ghost', 'clover', 'armor', 'angel', 'demon'].every((k) => Array.isArray(CARD_ICON_MAPS[k]) && CARD_ICON_MAPS[k].length === 8)
      && Object.values(CARD_ICON_MAPS).every((rows) => rows.length === 8 && rows.every((row) => row.length === 8))
      && iconSvg('ghost').includes('<svg'), 'icons');

  check('8 把枪区分度：豆豆/三连步枪/狙击/爆米花机/加特林/薄荷激光/泡泡糖/橡皮鸭',
    WEAPON_LIST.length === 8
      && WEAPON_LIST.every((id) => WEAPONS[id] && WEAPONS[id].name && WEAPONS[id].desc && WEAPONS[id].damage > 0)
      && WEAPONS.peashooter.name === '焦糖豆豆枪'
      && WEAPONS['toffee-rifle'].burst === 3
      && WEAPONS['lollipop-sniper'].weakMult >= 2.5 && WEAPONS['lollipop-sniper'].damage >= 30
      && WEAPONS['bubble-shotgun'].name === '爆米花机' && WEAPONS['bubble-shotgun'].pellets === 6
      && WEAPONS['caramel-minigun'].spinUp === true && WEAPONS['caramel-minigun'].magazine >= 30
      && WEAPONS['mint-laser'].projectile === 'laser' && WEAPONS['mint-laser'].pierceObstacle === true && WEAPONS['mint-laser'].pierceBonus >= 9
      && WEAPONS['gum-bubbler'].projectile === 'gum' && WEAPONS['gum-bubbler'].slowRadius >= 20 && WEAPONS['gum-bubbler'].slowMult < 0.7
      && WEAPONS['duck-homing'].projectile === 'duck' && WEAPONS['duck-homing'].homing > 0,
    JSON.stringify(WEAPON_LIST.map((id) => WEAPONS[id].name)));

  check('24 张专属强化卡：8 把枪各 3 张、上限 1 张、仅对应枪械可随机到',
    EXCLUSIVE_CARDS.length === 24
      && WEAPON_LIST.every((wid) => EXCLUSIVE_CARDS.filter((c) => c.exclusive === wid).length === 3)
      && EXCLUSIVE_CARDS.every((c) => c.max === 1 && c.bonds && c.bonds.includes('popcorn-frenzy'))
      && EXCLUSIVE_CARDS.some((c) => c.id === 'pea-twin') && EXCLUSIVE_CARDS.some((c) => c.id === 'duck-flock')
      && EXCLUSIVE_CARDS.some((c) => c.id === 'laser-prism') && EXCLUSIVE_CARDS.some((c) => c.id === 'popcorn-burst'));

  check('卡池过滤：只出当前枪械专属卡，最多 1 张专属，专属出现率约 24% 且不影响三选一数量',
    (() => {
      const rng = createRng(424242);
      let exclusiveTotal = 0, rolls = 0, bad = 0, maxEx = 0;
      for (let i = 0; i < 400; i += 1) {
        const choices = rollCardChoices(rng, {}, { weaponId: 'mint-laser' });
        if (choices.length !== 3) bad += 1;
        const ex = choices.filter((c) => c.exclusive);
        exclusiveTotal += ex.length; maxEx = Math.max(maxEx, ex.length); rolls += 1;
        for (const c of ex) if (CARD_MAP[c.cardId].exclusive !== 'mint-laser') bad += 1;
      }
      const rate = exclusiveTotal / rolls;
      return bad === 0 && maxEx <= 1 && rate > 0.17 && rate < 0.31;
    })());

  check('基础卡主题化改名：爆米花机械、并排糖豆、穿透糖针、弹力软糖、幽灵糖等',
    CARD_MAP['twin-shot'].name === '双响糖豆' && CARD_MAP['double-row'].name === '并排糖豆'
      && CARD_MAP['pierce-candy'].name === '穿透糖针' && CARD_MAP['bouncy-bean'].name === '弹力软糖'
      && CARD_MAP['ghost-candy'].name === '幽灵糖' && CARD_MAP['quick-reload'].name === '快手装糖'
      && CARD_MAP['big-mag'].name === '大号糖罐');

  check('幽灵糖：只让主角穿障碍 + 免疫地形，不给子弹穿透（普通枪 pierceObstacle=false、pierce 不变）',
    (() => {
      const base = computeStats({}, 'peashooter', []);
      const ghost = computeStats({ 'ghost-candy': { count: 1, total: 1 } }, 'peashooter', []);
      return ghost.ghost === true && ghost.pierce === base.pierce && ghost.pierceObstacle === false
        && ghost.pierceObstacle === false && base.pierceObstacle === false
        && /幽灵糖[\s\S]{0,160}只有主角/.test(coreSource)
        && /只有薄荷激光（pierceObstacle）能穿透；幽灵糖不再让子弹穿墙/.test(mainSource)
        && /if \(stats\.ghost\)[\s\S]{0,260}else \{\s*resolveObstacleCollision/.test(mainSource);
    })());

  check('薄荷激光：pierceObstacle=true + projectile=laser + 高弹速；泡泡糖与橡皮鸭字段进入 stats',
    (() => {
      const l = computeStats({}, 'mint-laser', []);
      const g = computeStats({}, 'gum-bubbler', []);
      const d = computeStats({}, 'duck-homing', []);
      return l.projectile === 'laser' && l.pierceObstacle === true && l.pierce >= 99 && l.bulletSpeed >= 500
        && g.projectile === 'gum' && g.slowRadius >= 20 && g.slowTime >= 2 && g.slowMult <= 0.6
        && d.projectile === 'duck' && d.homing > 2;
    })());

  check('恶魔卡必须付出代价：血肉契约/狂潮/痛苦献祭都有明确减益',
    (() => {
      const base = computeStats({}, 'peashooter', []);
      const pact = computeStats({}, 'peashooter', ['demon-pact']);
      const thirst = computeStats({}, 'peashooter', ['demon-thirst']);
      const eye = computeStats({}, 'peashooter', ['demon-eye']);
      return pact.maxHp <= Math.round(base.maxHp * 0.75) && pact.damage > base.damage * 1.4
        && thirst.fireInterval < base.fireInterval && thirst.reloadTime > base.reloadTime * 1.2
        && eye.weakMult > base.weakMult * 1.5 && eye.damageTakenMult > base.damageTakenMult * 1.2
        && SPECIAL_CARDS.filter((c) => c.kind === 'demon').every((c) => /代价：/.test(c.effectText));
    })());

  check('天使卡偏守护：自动护盾/生命泉/福泽回血/免死金牌',
    (() => {
      const base = computeStats({}, 'peashooter', []);
      const shield = computeStats({}, 'peashooter', ['angel-shield']);
      const fountain = computeStats({}, 'peashooter', ['angel-fountain']);
      const bless = computeStats({}, 'peashooter', ['angel-blessing']);
      const savior = computeStats({}, 'peashooter', ['angel-savior']);
      return shield.autoShield === true && shield.autoShieldInterval > 0
        && fountain.maxHp >= base.maxHp + 30
        && bless.luckBonus >= 2 && bless.supplyHealPct > 0
        && savior.cheatDeath === true
        && SPECIAL_CARDS.filter((c) => c.kind === 'angel').every((c) => !/代价：/.test(c.effectText));
    })());

  check('天使/恶魔二选一：每次恰好 1 天使 + 1 恶魔，顺序随机',
    (() => {
      const rng = createRng(77);
      const kinds = new Set();
      for (let i = 0; i < 30; i += 1) {
        const pair = rollSpecialChoices(rng);
        const k = pair.map((c) => c.kind).sort().join(',');
        if (k !== 'angel,demon' || pair.length !== 2) return false;
        kinds.add(pair[0].kind);
        if (!SPECIAL_MAP[pair[0].cardId] || !SPECIAL_MAP[pair[1].cardId]) return false;
      }
      return kinds.size === 2;
    })());

  check('5 条羁绊 + 阈值 + 选择预览提醒函数：爆米花/硬糖/幸运/狙击/灵异茶会',
    (() => {
      const ids = BONDS.map((b) => b.id).sort().join(',');
      const up = applyCardPick(applyCardPick({}, { cardId: 'light-soles', value: 0.1 }), { cardId: 'ghost-candy', value: 1 });
      const act = bondPreview(up, CARD_MAP['big-bean']);
      const counts = bondCounts({ ...up, 'big-bean': { count: 1, total: 1 } });
      const st = bondStates({ ...up, 'big-bean': { count: 1, total: 1 } });
      const ghost = st.find((b) => b.id === 'ghost-tea');
      return ids === 'ghost-tea,hard-candy-line,lucky-dessert,popcorn-frenzy,sniper-club'
        && BONDS.length === 5 && BONDS.every((b) => b.thresholds.length >= 2)
        && act.length === 1 && act[0].includes('灵异茶会')
        && counts['ghost-tea'] === 3 && ghost.level === 2
        && bondPreview({}, CARD_MAP['quick-reload']).length === 0;
    })());

  check('羁绊实际生效：射速/减伤/幸运/弱点/移速+伤害 + 枪械觉醒（同枪 2 张专属卡）',
    (() => {
      const base = computeStats({}, 'peashooter', []);
      const pop2 = computeStats({ 'twin-shot': { count: 1, total: 1 }, 'pierce-candy': { count: 1, total: 1 } }, 'peashooter', []);
      const pop4 = computeStats({ 'twin-shot': { count: 1, total: 1 }, 'pierce-candy': { count: 1, total: 1 }, 'bouncy-bean': { count: 1, total: 1 }, 'double-row': { count: 1, total: 1 } }, 'peashooter', []);
      const hard4 = computeStats({ 'pudding-coat': { count: 1, total: 1.2 }, 'hard-candy': { count: 2, total: 0.2 }, 'light-soles': { count: 1, total: 0.1 } }, 'peashooter', []);
      const lucky4 = computeStats({ 'lucky-clover': { count: 2, total: 2 }, 'sugar-recycle': { count: 1, total: 0.2 }, 'big-mag': { count: 1, total: 3 } }, 'peashooter', []);
      const sniper4 = computeStats({ 'star-needle': { count: 1, total: 0.15 }, 'crit-burst': { count: 1, total: 1 }, 'big-bean': { count: 1, total: 1 }, 'bean-boost': { count: 1, total: 0.2 } }, 'peashooter', []);
      const awaken = computeStats({ 'pea-twin': { count: 1, total: 1 }, 'pea-jar': { count: 1, total: 1 } }, 'peashooter', []);
      const noAwaken = computeStats({ 'pea-twin': { count: 1, total: 1 } }, 'peashooter', []);
      return pop2.fireInterval < base.fireInterval
        && pop4.bondFreeShotEvery === 7 && pop4.fireInterval < pop2.fireInterval
        && hard4.bondShieldNova === true && hard4.damageTakenMult < base.damageTakenMult * 0.9
        && lucky4.luckBonus >= 4 && lucky4.bondLuckDrop === true
        && sniper4.weakMult > base.weakMult * 1.25 && sniper4.critBurst >= 0.6
        && awaken.gunAwaken === true && noAwaken.gunAwaken === false && awaken.damage > noAwaken.damage;
    })());

  check('双响 + 并排同时生效且不冲突：bulletCount=2、rowCount=2，单发一左一右再前后',
    (() => {
      const s = computeStats({ 'twin-shot': { count: 1, total: 1 }, 'double-row': { count: 1, total: 1 } }, 'peashooter', []);
      return s.bulletCount === 2 && s.rowCount === 2 && s.damage < 7;
    })());

  check('4 个大招定义与击杀能量规则：普通 3 / 精英 10 / Boss 20，上限 100，冷却期间不充能',
    ULT_LIST.length === 4 && ULT_LIST.every((id) => ULTS[id] && ULTS[id].cooldown >= 20 && ULTS[id].energyMax === 100 && ULTS[id].desc)
      && ULTS['sugar-overload'].duration === 8 && ULTS['sugar-overload'].weakDuration === 4
      && ULTS['time-stop'].duration === 3.5 && ULTS['time-stop'].bossDuration === 1.5
      && ULTS['whale-rush'].damage > 40 && ULTS['whale-rush'].bossDamage > 100
      && ULTS['cream-barrier'].shield >= 5 && ULTS['cream-barrier'].healPct > 0
      && ULT_ENERGY_PER_KILL.normal === 3 && ULT_ENERGY_PER_KILL.elite === 10 && ULT_ENERGY_PER_KILL.boss === 20
      && /g\.ultCooldown > 0\) return;/.test(mainSource)
      && /if \(g\.ultFreeze > 0\) g\.ultFreeze = Math\.max\(0, g\.ultFreeze - dt\)/.test(mainSource),
    JSON.stringify(ULT_ENERGY_PER_KILL));

  check('8 种 Boss 词缀与后期概率：<20 无、20~29 35%、30~39 60%+15%、≥40 80%+35% 最多 2 个',
    BOSS_AFFIXES.length === 8
      && ['sugar-shell', 'frenzy', 'regen', 'thorn', 'laser-eye', 'split', 'overclock', 'thick-hide'].every((id) => BOSS_AFFIX_MAP[id])
      && bossAffixChances(10).one === 0 && bossAffixChances(20).one === 0.35 && bossAffixChances(30).one === 0.6 && bossAffixChances(30).two === 0.15
      && bossAffixChances(40).one === 0.8 && bossAffixChances(40).two === 0.35
      && rollBossAffixes(10, () => 0).length === 0
      && rollBossAffixes(40, () => 0).length === 2
      && rollBossAffixes(40, () => 0.99).length === 0);

  check('无限波次：每 5 波暴走（幸运+1）、每 10 波 Boss（幸运+2 + 天使/恶魔 + 词缀），敌人数量递增',
    waveKind(1) === 'normal' && waveKind(5) === 'frenzy' && waveKind(10) === 'boss' && waveKind(20) === 'boss'
      && buildWavePlan(5, createRng(1)).luckReward === 1 && buildWavePlan(10, createRng(1)).luckReward === 2
      && buildWavePlan(10, createRng(1)).bossAffixes.length === 0
      && buildWavePlan(20, createRng(2)).subtitle.includes('改造 Boss')
      && buildWavePlan(1, createRng(1)).spawns.length < buildWavePlan(9, createRng(1)).spawns.length
      && waveScale(10).hp > waveScale(1).hp && waveScale(20).damage > waveScale(1).damage
      && sumWaves(20) >= 228);

  check('6 种新敌人定义完整：弹弓兵/电池怪/泡泡蟹/刺刺球/扭蛋机/小丑 + 解锁波次递增',
    ['slingshot', 'battery', 'bubblecrab', 'spiky', 'gacha', 'clown'].every((id) => ENEMY_TYPES[id] && ENEMY_UNLOCK_WAVE[id] >= 6)
      && ENEMY_TYPES.slingshot.static === true && ENEMY_TYPES.slingshot.windTime >= 1
      && ENEMY_TYPES.battery.pulseRange > 0 && ENEMY_TYPES.battery.hasteMult > 1
      && ENEMY_TYPES.bubblecrab.bubbleHp === 3 && ENEMY_TYPES.bubblecrab.bubbleRadius >= 8
      && ENEMY_TYPES.spiky.curlTime > 0 && ENEMY_TYPES.spiky.reflectSpeed > 0
      && ENEMY_TYPES.gacha.maxMinions === 4 && ENEMY_TYPES.gacha.summonInterval >= 5
      && ENEMY_TYPES.clown.phaseTime > 0 && ENEMY_TYPES.clown.explodeRadius > 0
      && Object.keys(ENEMY_TYPES).length === 20
      && Object.values(ENEMY_UNLOCK_WAVE).every((w) => w >= 1));

  check('充能条规则：8 起步每张 +2、上限 12（第 12 张需 30，满卡恢复 32），20 波敌人总量足够拿满',
    SUPPLY_CHARGE.base === 8 && SUPPLY_CHARGE.step === 2 && SUPPLY_CHARGE.cap === 12
      && chargeNeedFor(0) === 8 && chargeNeedFor(11) === 30 && chargeNeedFor(12) === 32
      && Array.from({ length: 12 }, (_, i) => chargeNeedFor(i)).reduce((a, b) => a + b, 0) === 228
      && sumWaves(20) >= 228);

  check('满 12 张后抽卡改为恢复补给（回血/护盾/加速/补弹），不占卡池上限',
    (() => {
      let up = {};
      const ids = CARDS.map((c) => c.id);
      let i = 0;
      while (totalCardCount(up) < CARD_HAND_CAP && i < ids.length * 3) {
        const card = CARD_MAP[ids[i % ids.length]];
        i += 1;
        if ((up[card.id]?.count || 0) >= card.max) continue;
        up = applyCardPick(up, { cardId: card.id, value: cardPickValue(card, 'common') });
      }
      const rec = rollCardChoices(createRng(5), up, { weaponId: 'peashooter' });
      return totalCardCount(up) === 12 && cardCapReached(up)
        && rec.length === 3 && rec.every((c) => c.recovery && ['refill-heal', 'refill-shield', 'refill-speed', 'refill-ammo'].includes(c.cardId));
    })());

  check('掉落表：主要掉充能布丁，低概率追加回血/加速/护盾，小丑死亡留下爆炸预警',
    /const pudCount = e\.elite \? 2 : 1;[\s\S]{0,120}spawnPickup\('pudding'/.test(mainSource)
      && /bonusChance = \(e\.elite \? 0\.4 : 0\.12\)/.test(mainSource)
      && /roll < 0\.4 \? 'strawberry'/.test(mainSource)
      && /g\.blasts\.push\(\{ x: e\.x, y: e\.y, radius: def\.explodeRadius/.test(mainSource));

  check('Bug 修复源码：drawPickups 过滤 active、portal 继续 updateBullets、静态怪不击退',
    /function drawPickups\(\w*\)[\s\S]{0,220}if \(!p\.active\) continue;/.test(renderSource)
      && /phase === 'portal'：[\s\S]{0,480}updateBullets\(dt\)/.test(mainSource)
      && /!def\.static && !def\.obstacleBound && !def\.boss/.test(mainSource));

  check('v4 满 12 张后恢复补给需求 32→40→48→56→64→72 封顶 72，未满 12 张不递增', 
    chargeNeedFor(11, 5) === 30
      && [0, 1, 2, 3, 4, 5, 6, 9].map((n) => chargeNeedFor(12, n)).join(',') === '32,40,48,56,64,72,72,72'
      && SUPPLY_CHARGE.cap === 12 && SUPPLY_CHARGE.recoveryMaxStep === 5);

  check('v4 神魔契约上限 3（天使≤2、恶魔≤2、同卡仅 1 次）且超限时随机池自动过滤', 
    SPECIAL_CAPS.total === 3 && SPECIAL_CAPS.angel === 2 && SPECIAL_CAPS.demon === 2 && SPECIAL_CAPS.sameCard === 1
      && canTakeSpecial([], 'angel-shield') === true
      && canTakeSpecial(['angel-shield'], 'angel-shield') === false
      && canTakeSpecial(['angel-shield', 'angel-fountain'], 'angel-blessing') === false
      && canTakeSpecial(['angel-shield', 'angel-fountain', 'demon-pact'], 'demon-thirst') === false
      && (() => {
        const rng = createRng(90210);
        for (let i = 0; i < 80; i += 1) {
          const owned = ['angel-shield', 'angel-fountain'];
          const choices = rollSpecialChoices(rng, owned);
          if (choices.some((c) => SPECIAL_MAP[c.cardId].family === 'angel')) return false;
          if (choices.some((c) => !canTakeSpecial(owned, c.cardId))) return false;
        }
        return rollSpecialChoices(createRng(7), ['angel-shield', 'angel-fountain', 'demon-pact']).length === 0;
      })());

  check('v4 每第 5 次补给保底当前枪械相关卡（枪械通用卡或本枪专属卡）', 
    (() => {
      const rng = createRng(555);
      for (let i = 0; i < 120; i += 1) {
        const choices = rollCardChoices(rng, {}, { weaponId: 'mint-laser', guaranteedRelated: true, luck: 0 });
        if (choices.length !== 3) return false;
        if (!choices.some((c) => c.exclusive === 'mint-laser' || CARD_MAP[c.cardId].family === 'weapon')) return false;
        if (new Set(choices.map((c) => c.cardId)).size !== 3) return false;
      }
      return true;
    })());

  check('v4 挑战契约 3 档（标准/硬糖/暴走）与混沌暴走波规则（>30 的非 Boss 5 倍波）', 
    CONTRACT_LIST.length === 3 && CONTRACTS.none.enemyHp === 1
      && CONTRACTS['hard-candy'].enemyHp > 1 && CONTRACTS['hard-candy'].enemyDamage > 1 && CONTRACTS['hard-candy'].luck > 0
      && CONTRACTS['sugar-storm'].enemySpeed > 1 && CONTRACTS['sugar-storm'].chargeGain > 1
      && CHAOS_RULES.length === 3 && isChaosWave(35) && isChaosWave(45) && !isChaosWave(30) && !isChaosWave(40) && !isChaosWave(20)
      && rollChaosRule(createRng(3)).id && buildWavePlan(35, createRng(9)).chaos === true
      && buildWavePlan(35, createRng(9)).title === '混沌暴走波'
      && buildWavePlan(40, createRng(9)).kind === 'boss' && !buildWavePlan(40, createRng(9)).chaos);

  /* ===================== 2. 桌面端 UI 与流程 ===================== */
  await setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await goto('game/toybox-blaster', 800);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
  // 图鉴写入 localStorage；测试前清空以保证收集数量断言可重复
  await js(`(() => { localStorage.removeItem('mod-toybox-blaster-codex-v1'); location.reload(); return true; })()`);
  await sleep(700);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
  check('开局准备页：4 个大招可选（默认糖分过载）、图鉴入口、开始闯关',
    (await js(`document.querySelectorAll('[data-ult-pick]').length`)) === 4
      && (await js(`document.querySelector('[data-ult-pick="sugar-overload"]').classList.contains('is-active')`)) === true
      && (await js(`Boolean(document.querySelector('[data-open-codex]'))`)) === true
      && (await snap()).phase === 'ready');

  await click('[data-ult-pick="time-stop"]');
  await sleep(60);
  check('准备页切换大招为时间暂停：选中态切换', await js(`document.querySelector('[data-ult-pick="time-stop"]').classList.contains('is-active')`));

  check('v4 准备页 3 个挑战契约按钮、说明与选中态（标准/硬糖/暴走）',
    (await js(`document.querySelectorAll('[data-contract-pick]').length`)) === 3
      && (await js(`document.querySelector('[data-contract-pick="none"]').classList.contains('is-active')`)) === true
      && (await js(`Boolean(document.querySelector('[data-contract-desc]')?.textContent.trim())`)) === true);
  await click('[data-contract-pick="hard-candy"]');
  await sleep(60);
  check('v4 切换硬糖试炼契约：选中态与运行状态记录契约、说明同步',
    (await js(`document.querySelector('[data-contract-pick="hard-candy"]').classList.contains('is-active')`)) === true
      && (await snap()).contractId === 'hard-candy'
      && (await js(`document.querySelector('[data-contract-desc]').textContent`)).includes('15%'));
  await click('[data-contract-pick="none"]');
  await sleep(40);

  await click('[data-open-codex]');
  await sleep(150);
  const codexReady = {
    overlay: (await snap()).overlays.codex,
    summary: await js(`document.querySelector('[data-codex-summary]').textContent`),
    items: await js(`document.querySelectorAll('.mod-toybox-codex-item').length`)
  };
  await js(`document.querySelector('[data-codex-tab="weapons"]').click()`);
  await sleep(80);
  const codexWeapons = { tabs: await js(`document.querySelectorAll('.mod-toybox-codex-tab').length`), items: await js(`document.querySelectorAll('.mod-toybox-codex-item').length`) };
  await js(`document.querySelector('[data-codex-tab="ults"]').click()`);
  await sleep(80);
  const codexUlts = await js(`document.querySelectorAll('.mod-toybox-codex-item').length`);
  await js(`document.querySelector('[data-codex-tab="bonds"]').click()`);
  await sleep(80);
  const codexBonds = await js(`document.querySelectorAll('.mod-toybox-codex-item').length`);
  await js(`document.querySelector('[data-codex-tab="elements"]').click()`);
  await sleep(80);
  const codexElements = await js(`document.querySelectorAll('.mod-toybox-codex-item').length`);
  await js(`document.querySelector('[data-codex-tab="cards"]').click()`);
  await sleep(60);
  check('开局前图鉴：7 页签（含元素/敌人/Boss），卡片 56 项（49 卡 + 7 天使/恶魔）、枪械 8、大招 4、羁绊 5、元素 7',
    codexReady.overlay === true && codexReady.items === 56 && codexWeapons.tabs === 7
      && codexWeapons.items === 8 && codexUlts === 4 && codexBonds === 5 && codexElements === 7
      && /已收集：卡片 0\/56 · 枪械 0\/8 · 大招 0\/4 · 羁绊 0\/5 · 元素 0\/7 · 敌人 0\/19 · Boss 0\/6/.test(codexReady.summary.replace(/\s+/g, ' ')),
    JSON.stringify({ ...codexReady, codexWeapons, codexUlts, codexBonds, codexElements }));
  await click('[data-codex-close]');
  await sleep(80);

  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3000);
  const offered = await js(`[...document.querySelectorAll('[data-weapon-id]')].map((b) => ({ id: b.dataset.weaponId, text: b.textContent }))`);
  check('开局随机展示 3 把不同枪械卡片（名称/说明/数值），全部来自 8 把枪池',
    offered.length === 3 && new Set(offered.map((o) => o.id)).size === 3
      && offered.every((o) => WEAPON_LIST.includes(o.id) && o.text.length > 10),
    JSON.stringify(offered.map((o) => o.id)));
  await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(80);
  const startSnap = await snap();
  check('选择枪械后进入第 1 波战斗，状态栏 6 项（生命/充能/大招/弹药/补给/武器）就位',
    startSnap.phase === 'playing' && startSnap.wave === 1
      && (await js(`['hp','charge','ult','ammo','supply','weapon'].every((k) => Boolean(document.querySelector('.mod-toybox-hud-' + k + ', .mod-toybox-stat-' + k) || document.querySelector('[data-' + k + ']')))`)) === true
      && startSnap.ult.id === 'time-stop' && startSnap.ult.energy === 0,
    JSON.stringify({ phase: startSnap.phase, ult: startSnap.ult }));

  /* ===================== 3. 桌面战斗与 bug 回归 ===================== */
  await hook(`startWith('peashooter')`);
  await sleep(50);
  const beforeShot = await snap();
  await tap(320, 60);
  const afterShot = await snap();
  check('桌面左键单发：耗 1 发弹药、发射 1 颗子弹、射击计数 +1',
    afterShot.player.ammo === beforeShot.player.ammo - 1 && afterShot.stats.shots >= 1 && afterShot.stats.shots <= beforeShot.stats.shots + 1,
    JSON.stringify({ before: beforeShot.player.ammo, after: afterShot.player.ammo, shots: afterShot.stats.shots }));

  await hook(`addCard('twin-shot')`);
  await hook(`addCard('double-row')`);
  await hook(`startWith('peashooter')`);
  await sleep(40);
  await hook(`addCard('twin-shot')`);
  await hook(`addCard('double-row')`);
  await sleep(50);
  const b24 = await snap();
  const ammoBefore = b24.player.ammo;
  await js(`(() => { const c = document.querySelector('[data-canvas]'); const r = c.getBoundingClientRect(); const ev = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.2, pointerId: 41, pointerType: 'mouse', button: 0 }); c.dispatchEvent(ev); return true; })()`);
  await sleep(22);
  await js(`window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 41, pointerType: 'mouse', button: 0 }))`);
  const mid24 = await snap();
  check('双响糖豆 + 并排糖豆同时生效：一次左键只耗 1 发，射出 4 颗（前后 × 左右）',
    (mid24.player.bulletCount === 2 && mid24.player.rowCount === 2)
      && mid24.player.ammo === ammoBefore - 1 && mid24.bulletCount >= 4,
    JSON.stringify({ ammo: [ammoBefore, mid24.player.ammo], bullets: mid24.bulletCount, stats: [mid24.player.bulletCount, mid24.player.rowCount] }));

  // 右键不再攻击；能量满才释放大招
  await hook(`startWith('peashooter')`);
  await sleep(40);
  await hook(`selectUlt('time-stop')`);
  await hook(`setUltEnergy(0)`);
  const preRight = await snap();
  await dispatchCanvas('pointerdown', 200, 80, 2);
  await sleep(60);
  const noUlt = await snap();
  await hook(`setUltEnergy(100)`);
  await dispatchCanvas('pointerdown', 200, 80, 2);
  await sleep(120);
  const afterUlt = await snap();
  check('右键不攻击：未满能量不发射/不耗弹；满能量右键释放时间暂停（时停>0、能量清零、进入冷却、计数+1）',
    noUlt.stats.shots === preRight.stats.shots && noUlt.ult.used === preRight.ult.used
      && afterUlt.ult.used === 1 && afterUlt.ult.energy === 0 && afterUlt.ult.cooldown > 20 && afterUlt.ult.freeze > 0
      && afterUlt.stats.shots === preRight.stats.shots,
    JSON.stringify({ noUlt: noUlt.ult, afterUlt: afterUlt.ult }));

  // 冷却期间击杀不回能
  await hook(`startWith('peashooter')`);
  await sleep(40);
  await hook(`selectUlt('time-stop')`);
  await hook(`setUltEnergy(100)`);
  await hook(`castUlt()`);
  await hook(`spawnEnemy('spring', 260, 60)`);
  await sleep(40);
  await hook(`hurtEnemyAt(0, 9999)`);
  await sleep(120);
  const cdGain = await snap();
  check('大招冷却期间击杀不充能（能量保持 0）', cdGain.ult.cooldown > 0 && cdGain.ult.energy === 0, JSON.stringify(cdGain.ult));

  // 击杀充能：普通 +3、精英 +10、Boss +20
  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`selectUlt('whale-rush')`);
  await hook(`spawnEnemy('spring', 260, 60)`);
  await sleep(30);
  const killIdx = (await snap()).enemies.findIndex((e) => e.type === 'spring');
  await hook(`hurtEnemyAt(${killIdx}, 9999)`);
  const eNormal = (await snap()).ult.energy;
  await hook(`spawnEnemy('spring', 280, 60, { elite: true })`);
  await sleep(30);
  const eliteIdx = (await snap()).enemies.findIndex((e) => e.type === 'spring' && e.elite);
  await hook(`hurtEnemyAt(${eliteIdx}, 9999)`);
  const eElite = (await snap()).ult.energy;
  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`selectUlt('whale-rush')`);
  await hook(`spawnEnemy('boss', 184, 60, { affixes: [] })`);
  await sleep(30);
  await hook(`hurtEnemyAt(${(await snap()).enemies.findIndex((e) => e.type === 'boss')}, 99999)`);
  await sleep(60);
  const eBoss = (await snap()).ult.energy;
  check('击杀累积大招能量：普通 +3、精英 +10、Boss +20', eNormal === 3 && eElite === 13 && eBoss === 20, JSON.stringify({ eNormal, eElite, eBoss }));

  // 鲸鱼 + 奶盖 + 糖分过载
  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`selectUlt('whale-rush')`);
  await hook(`setUltEnergy(100)`);
  await hook(`spawnEnemy('spring', 120, 120)`);
  await sleep(30);
  const whaleKills0 = (await snap()).kills;
  await hook(`castUlt()`);
  await hook(`advance(0.8)`);
  const whaleSnap = await snap();
  check('大招·鲸鱼冲冲：横穿舞台击杀/击退普通敌人并清空敌弹', whaleSnap.ult.used === 1 && whaleSnap.kills > whaleKills0 && whaleSnap.enemyBulletCount === 0, JSON.stringify({ used: whaleSnap.ult.used, kills: [whaleKills0, whaleSnap.kills] }));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`selectUlt('whale-rush')`);
  await hook(`setUltEnergy(100)`);
  await hook(`spawnEnemy('cannon', 184, 154, { hpMult: 50 })`);
  await sleep(40);
  const wStaticBefore = (await snap()).enemies.find((e) => e.type === 'cannon');
  await hook(`castUlt()`);
  await sleep(1250);
  const wStaticAfter = (await snap()).enemies.find((e) => e.type === 'cannon');
  check('v4 大肥鲸全屏海浪：固定炮台也被强制上推并受伤（从舞台下方向上方横扫）',
    Boolean(wStaticBefore && wStaticAfter) && wStaticAfter.y < wStaticBefore.y - 8 && wStaticAfter.hp < wStaticAfter.maxHp,
    JSON.stringify({ before: wStaticBefore && { y: wStaticBefore.y, hp: wStaticBefore.hp }, after: wStaticAfter && { y: wStaticAfter.y, hp: wStaticAfter.hp, maxHp: wStaticAfter.maxHp } }));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`selectUlt('cream-barrier')`);
  await hook(`damagePlayer(55, true)`);
  await sleep(50);
  const lowHp = (await snap()).player.hp;
  await hook(`setUltEnergy(100)`);
  await hook(`castUlt()`);
  const barrierSnap = await snap();
  check('大招·奶盖结界：获得护盾并回复 20% 生命', barrierSnap.player.shieldTimer > 5 && barrierSnap.player.hp >= lowHp + 15, JSON.stringify({ hp: [lowHp, barrierSnap.player.hp], shield: barrierSnap.player.shieldTimer }));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`selectUlt('sugar-overload')`);
  await hook(`setUltEnergy(100)`);
  await hook(`freezeWaveSpawns()`);
  await hook(`killAll()`);
  await hook(`setPlayerPos(40, 170)`);
  await hook(`castUlt()`);
  const overSnap = await snap();
  await hook(`advance(8.2)`);
  const weakSnap = await snap();
  check('大招·糖分过载：8 秒增益后进入 4 秒虚弱（虚弱倒计时 >0）', overSnap.ult.buff > 7 && weakSnap.ult.weak > 2.5 && weakSnap.ult.buff === 0, JSON.stringify({ buff: overSnap.ult.buff, weak: weakSnap.ult.weak }));

  // 静态炮台 Bug 修复
  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`spawnEnemy('cannon', 260, 130)`);
  await sleep(40);
  const cIdx = (await snap()).enemies.findIndex((e) => e.type === 'cannon');
  const cBefore = (await snap()).enemies[cIdx];
  await hook(`hurtEnemyAt(${cIdx}, 8, { x: 270, y: 130, weak: false, source: 'bullet', knockX: 40, knockY: 0 })`);
  await sleep(80);
  const cAfter = (await snap()).enemies.find((e) => e.type === 'cannon');
  check('Bug 修复：积木炮台/积木兵等固定怪被击中不再被强制击退位移',
    cAfter && Math.hypot(cAfter.x - cBefore.x, cAfter.y - cBefore.y) < 0.8 && cAfter.hp < cBefore.hp,
    JSON.stringify({ before: [cBefore.x, cBefore.y], after: [cAfter.x, cAfter.y], hp: [cBefore.hp, cAfter.hp] }));

  // 拾取物消失 + 清场子弹/伤害数字/掉落物不残留
  await hook(`startWith('peashooter')`);
  await sleep(40);
  const clearArena = (await snap()).arena;
  const clearY = findClearHorizontal(clearArena, 40, 330) || 60;
  await hook(`setPlayerPos(184, ${clearY})`);
  await hook(`spawnPickup('pudding', 232, ${clearY})`);
  await hook(`spawnPickup('strawberry', 136, ${clearY})`);
  await hook(`spawnEnemy('cannon', 300, ${clearY})`);
  await sleep(30);
  // 开火留下子弹与伤害数字，再清场
  await tap(320, clearY);
  await sleep(20);
  const prePortal = await snap();
  await hook(`skipWave()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'portal'`, 3000);
  await hook(`advance(1.8)`);
  const portalSnap = await snap();
  check('清场传送门阶段：残留子弹自然消失、伤害数字清空、掉落物自动飞向主角并被拾取（不残留）',
    prePortal.bulletCount + prePortal.pickupCount >= 2
      && portalSnap.phase === 'portal' && portalSnap.bulletCount === 0 && portalSnap.pickups.length === 0
      && portalSnap.damageTexts.length === 0 && portalSnap.enemyBulletCount === 0,
    JSON.stringify({ pre: { b: prePortal.bulletCount, p: prePortal.pickupCount, d: prePortal.damageTexts.length }, post: { b: portalSnap.bulletCount, p: portalSnap.pickups.length, d: portalSnap.damageTexts.length } }));

  const preArena = portalSnap.arenaId;
  await portalNext();
  const nextWaveSnap = await snap();
  check('进入传送门换图：波次 +1、地图更换、主角回到初始安全位、无残留掉落/伤害数字',
    nextWaveSnap.phase === 'playing' && nextWaveSnap.wave === 2 && nextWaveSnap.arenaId !== preArena
      && Math.hypot(nextWaveSnap.player.x - PLAYER_START.x, nextWaveSnap.player.y - PLAYER_START.y) < 1.5
      && nextWaveSnap.pickups.length === 0 && nextWaveSnap.damageTexts.length === 0 && nextWaveSnap.bulletCount === 0,
    JSON.stringify({ preArena, arena: nextWaveSnap.arenaId, pos: [nextWaveSnap.player.x, nextWaveSnap.player.y] }));

  // 幽灵糖：角色穿障碍，但子弹仍被障碍挡住；薄荷激光穿障碍
  const obsTest = async (weaponId, ghost = false) => {
    await hook(`startWith(${JSON.stringify(weaponId)})`);
    await sleep(30);
    if (ghost) await hook(`addCard('ghost-candy')`);
    let a = (await snap()).arena;
    let ob = a.obstacles.find((o) => o.x > 34 && o.x + o.w < 300 && o.y > 26 && o.y + o.h < 180
      && !inObstacle(o.x + o.w + 18, o.y + o.h / 2, 6, a.obstacles, 5)) || a.obstacles[0];
    const py = clamp(ob.y + ob.h / 2, 24, 186);
    const px = Math.max(14, ob.x - 15);
    const tx = Math.min(342, ob.x + ob.w + 18);
    await hook(`setPlayerPos(${px}, ${py})`);
    await hook(`spawnEnemy('cannon', ${tx}, ${py}, { hpMult: 20 })`);
    await sleep(40);
    await tap(tx, py);
    await sleep(weaponId === 'mint-laser' ? 320 : 380);
    const s = await snap();
    const target = s.enemies.find((e) => e.type === 'cannon');
    return { targetHp: target?.hp ?? -1, targetMax: target?.maxHp ?? 1, bullets: s.bulletCount, ob, px, py, tx };
  };
  await hook(`startWith('peashooter')`);
  await sleep(30);
  const ghostArena = (await snap()).arena;
  const ghostOb = ghostArena.obstacles.find((o) => o.x > 34 && o.x + o.w < 320 && o.y > 26 && o.y + o.h < 180) || ghostArena.obstacles[0];
  await hook(`addCard('ghost-candy')`);
  await hook(`setPlayerPos(${ghostOb.x + ghostOb.w / 2}, ${ghostOb.y + ghostOb.h / 2})`);
  await sleep(100);
  const insideSnap = await snap();
  await hook(`startWith('peashooter')`);
  await sleep(30);
  const noGhostArena = (await snap()).arena;
  const noGhostOb = noGhostArena.obstacles.find((o) => o.w >= 12 && o.h >= 12) || noGhostArena.obstacles[0];
  await hook(`setPlayerPos(${noGhostOb.x + noGhostOb.w / 2}, ${noGhostOb.y + noGhostOb.h / 2})`);
  await sleep(100);
  const pushedSnap = await snap();
  const wasInsideGhost = noGhostOb === ghostOb || (noGhostOb.x === ghostOb.x && noGhostOb.y === ghostOb.y);
  check('幽灵糖：主角可站在障碍物中心不弹出；没拿时会被碰撞推出',
    insideSnap.player.ghost === true
      && Math.abs(insideSnap.player.x - (ghostOb.x + ghostOb.w / 2)) < 1.2 && Math.abs(insideSnap.player.y - (ghostOb.y + ghostOb.h / 2)) < 1.2
      && Math.hypot(pushedSnap.player.x - (noGhostOb.x + noGhostOb.w / 2), pushedSnap.player.y - (noGhostOb.y + noGhostOb.h / 2)) > 1.5,
    JSON.stringify({ inside: [insideSnap.player.x, insideSnap.player.y], pushed: [pushedSnap.player.x, pushedSnap.player.y], wasInsideGhost }));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  const ghostBullet = await obsTest('peashooter', true);
  check('普通糖豆不穿障碍（拿了幽灵糖也一样）：障碍后的炮台不掉血', ghostBullet.targetHp === ghostBullet.targetMax && ghostBullet.targetMax > 0, JSON.stringify(ghostBullet));
  const laserPen = await obsTest('mint-laser');
  check('薄荷激光可穿透障碍命中后方敌人', laserPen.targetHp < laserPen.targetMax && laserPen.targetMax > 0, JSON.stringify(laserPen));

  // 泡泡机蟹：泡泡挡普通弹、激光可穿过
  await hook(`startWith('peashooter')`);
  await sleep(30);
  const bArena = (await snap()).arena;
  const bY = findClearHorizontal(bArena, 130, 280) || 90;
  await hook(`setPlayerPos(184, ${bY})`);
  await hook(`spawnEnemy('bubblecrab', 250, ${bY})`);
  await sleep(30);
  let crabSnap = await snap();
  let crabIdx = crabSnap.enemies.findIndex((e) => e.type === 'bubblecrab');
  await hook(`setEnemyField(${crabIdx}, 'attackTimer', 0.05)`);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().enemyBullets.some((b) => b.kind === 'bubble')`, 2500);
  crabSnap = await snap();
  const bubble0 = crabSnap.enemyBullets.find((b) => b.kind === 'bubble');
  check('泡泡机蟹吐出大泡泡（可被击破、能挡子弹）', Boolean(bubble0) && bubble0.hp === 3 && bubble0.radius >= 8, JSON.stringify(bubble0));
  // 普通弹打泡泡
  await hook(`setPlayerPos(${clamp(bubble0.x - 26, 14, 350)}, ${clamp(bubble0.y, 14, 190)})`);
  await sleep(25);
  const bPos = (await snap()).enemyBullets.find((b) => b.kind === 'bubble');
  await tap(clamp(bPos.x + 2, 12, 356), clamp(bPos.y, 12, 194));
  await sleep(180);
  const afterBubble = await snap();
  const bubbleAfter = afterBubble.enemyBullets.filter((b) => b.kind === 'bubble').sort((a, b) => b.hp - a.hp)[0];
  check('普通糖豆会被泡泡挡下并消耗泡泡耐久（3 → 2 或更低）',
    (!bubbleAfter || bubbleAfter.hp < 3) && afterBubble.bulletCount < 4, JSON.stringify({ bubble: bubbleAfter, bullets: afterBubble.bulletCount }));

  await hook(`startWith('mint-laser')`);
  await sleep(30);
  await hook(`setPlayerPos(184, ${bY})`);
  await hook(`spawnEnemy('bubblecrab', 250, ${bY})`);
  await sleep(30);
  crabSnap = await snap();
  crabIdx = crabSnap.enemies.findIndex((e) => e.type === 'bubblecrab');
  await hook(`setEnemyField(${crabIdx}, 'attackTimer', 0.05)`);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().enemyBullets.some((b) => b.kind === 'bubble')`, 2500);
  const lBubble = (await snap()).enemyBullets.find((b) => b.kind === 'bubble');
  await hook(`setPlayerPos(${clamp(lBubble.x - 80, 14, 350)}, ${clamp(lBubble.y, 14, 190)})`);
  await sleep(25);
  const lBubbleNow = (await snap()).enemyBullets.find((b) => b.kind === 'bubble');
  await dispatchCanvas('pointermove', clamp(lBubbleNow.x + 2, 12, 356), clamp(lBubbleNow.y, 12, 194), 0);
  await sleep(35);
  await dispatchCanvas('pointerdown', clamp(lBubbleNow.x + 2, 12, 356), clamp(lBubbleNow.y, 12, 194), 0);
  await sleep(30);
  await dispatchCanvas('pointerup', clamp(lBubbleNow.x + 2, 12, 356), clamp(lBubbleNow.y, 12, 194), 0);
  await sleep(70);
  const afterLaserBubble = await snap();
  const sameBubble = afterLaserBubble.enemyBullets.find((b) => b.kind === 'bubble' && b.hp === 3);
  check('薄荷激光直接穿过泡泡，不消耗泡泡耐久', Boolean(sameBubble), JSON.stringify(afterLaserBubble.enemyBullets));

  // 刺刺球：蜷缩反弹普通弹，激光无视
  await hook(`startWith('peashooter')`);
  await sleep(30);
  const sArena = (await snap()).arena;
  const sY = findClearHorizontal(sArena, 184, 250) || 82;
  await hook(`setPlayerPos(184, ${sY})`);
  await hook(`spawnEnemy('spiky', 236, ${sY}, { hpMult: 10 })`);
  await sleep(30);
  let sSnap = await snap();
  let spIdx = sSnap.enemies.findIndex((e) => e.type === 'spiky');
  await hook(`setEnemyState(${spIdx}, 'curl')`);
  await hook(`setEnemyField(${spIdx}, 'timer', 5)`);
  const spHp0 = (await snap()).enemies[spIdx].hp;
  await tap(250, sY);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().enemyBullets.some((b) => b.kind === 'drop')`, 900);
  sSnap = await snap();
  const spNow = sSnap.enemies.find((e) => e.type === 'spiky');
  check('刺刺球玩偶蜷缩成刺球时反弹普通子弹：自身不掉血并反射出子弹',
    spNow && spNow.state === 'curl' && spNow.hp === spHp0 && sSnap.enemyBullets.some((b) => b.kind === 'drop'), JSON.stringify({ hp: [spHp0, spNow?.hp], eb: sSnap.enemyBullets }));

  await hook(`startWith('mint-laser')`);
  await sleep(30);
  await hook(`setPlayerPos(184, ${sY})`);
  await hook(`spawnEnemy('spiky', 236, ${sY}, { hpMult: 10 })`);
  await sleep(30);
  sSnap = await snap();
  spIdx = sSnap.enemies.findIndex((e) => e.type === 'spiky');
  await hook(`setEnemyState(${spIdx}, 'curl')`);
  await hook(`setEnemyField(${spIdx}, 'timer', 5)`);
  const spL0 = (await snap()).enemies[spIdx].hp;
  await tap(250, sY);
  await sleep(260);
  sSnap = await snap();
  const spL = sSnap.enemies.find((e) => e.type === 'spiky');
  check('薄荷激光无视刺刺球蜷缩反弹，正常造成伤害', spL && spL.hp < spL0, JSON.stringify({ hp: [spL0, spL?.hp] }));

  // 其余新敌 AI 冒烟：弹弓兵蓄力射击、电池怪加速队友、扭蛋机召唤、小丑虚化免伤+死亡爆炸
  await hook(`startWith('peashooter')`);
  await sleep(30);
  let tArena = (await snap()).arena;
  const tY = findClearHorizontal(tArena, 120, 300) || 70;
  await hook(`setPlayerPos(100, ${tY})`);
  await hook(`spawnEnemy('slingshot', 280, ${tY})`);
  await sleep(30);
  let tSnap = await snap();
  const slIdx = tSnap.enemies.findIndex((e) => e.type === 'slingshot');
  await hook(`setEnemyField(${slIdx}, 'attackTimer', 0.05)`);
  await sleep(1400);
  tSnap = await snap();
  const slFire = tSnap.enemyBullets.some((b) => b.kind === 'drop') || tSnap.enemies.find((e) => e.type === 'slingshot')?.state === 'wind';
  check('橡皮筋弹弓兵：蓄力后发射直线糖弹（可被障碍挡住）', slFire, JSON.stringify({ eb: tSnap.enemyBullets, en: tSnap.enemies.filter((e) => e.type === 'slingshot') }));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`setPlayerPos(184, 148)`);
  await hook(`spawnEnemy('battery', 184, 100)`);
  await hook(`spawnEnemy('spring', 184, 88)`);
  await sleep(30);
  tSnap = await snap();
  const batIdx = tSnap.enemies.findIndex((e) => e.type === 'battery');
  await hook(`setEnemyField(${batIdx}, 'attackTimer', 0.05)`);
  await hook(`advance(1.2)`);
  tSnap = await snap();
  const ally = tSnap.enemies.find((e) => e.type === 'spring');
  check('漏电电池怪：脉冲为附近敌人附加加速（hasteTimer > 0）', Boolean(ally && ally.hasteTimer > 0), JSON.stringify(ally));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`setPlayerPos(184, 148)`);
  await hook(`spawnEnemy('gacha', 290, 50)`);
  await sleep(30);
  tSnap = await snap();
  const gIdx = tSnap.enemies.findIndex((e) => e.type === 'gacha');
  await hook(`setEnemyField(${gIdx}, 'summonTimer', 0.05)`);
  await hook(`advance(1.2)`);
  tSnap = await snap();
  const gacha = tSnap.enemies.find((e) => e.type === 'gacha');
  const minions = tSnap.enemies.filter((e) => e.summonedBy > 0);
  check('扭蛋机怪：召唤小发条兵/小布丁，数量受上限 4 限制、本体慢速', Boolean(gacha) && minions.length >= 1 && minions.length <= 4, JSON.stringify({ minions: minions.length, gacha }));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`setPlayerPos(184, 148)`);
  await hook(`spawnEnemy('clown', 230, 148)`);
  await sleep(30);
  tSnap = await snap();
  let clIdx = tSnap.enemies.findIndex((e) => e.type === 'clown');
  await hook(`setEnemyField(${clIdx}, 'phaseTimer', 0.05)`);
  await hook(`advance(0.15)`);
  tSnap = await snap();
  const clownPhase = tSnap.enemies.find((e) => e.type === 'clown');
  const cHp0 = clownPhase.hp;
  clIdx = tSnap.enemies.findIndex((e) => e.type === 'clown');
  await hook(`hurtEnemyAt(${clIdx}, 9999)`);
  await hook(`advance(0.05)`);
  const clownStill = (await snap()).enemies.find((e) => e.type === 'clown');
  check('小丑怪虚化期间无敌（可见但打不到）', clownPhase.state === 'phase' && Boolean(clownStill) && clownStill.hp === cHp0, JSON.stringify({ state: clownPhase.state, hp: [cHp0, clownStill?.hp] }));
  await hook(`setPlayerPos(40, 30)`);
  await hook(`setEnemyField(${clIdx}, 'timer', 0)`);
  await hook(`advance(0.15)`);
  await hook(`hurtEnemyAt(${clIdx}, 9999)`);
  await hook(`advance(0.05)`);
  tSnap = await snap();
  check('小丑怪死亡后留下延迟爆炸（blasts 预警圈）', !tSnap.enemies.some((e) => e.type === 'clown') && tSnap.blasts.length >= 1, JSON.stringify(tSnap.blasts));
  await hook(`advance(2.6)`);
  const afterBlast = await snap();
  check('小丑怪爆炸结束预警圈消失', afterBlast.blasts.length === 0);

  // Boss 词缀运行时：糖壳护盾先吸伤
  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`spawnEnemy('boss', 184, 60, { affixes: ['sugar-shell', 'frenzy'] })`);
  await sleep(40);
  const bs0 = await snap();
  const bossIdx = bs0.enemies.findIndex((e) => e.type === 'boss');
  await hook(`hurtEnemyAt(${bossIdx}, 40, { x: 184, y: 50, weak: false, source: 'bullet' })`);
  const bs1 = await snap();
  check('Boss 词缀·糖壳：开局获得 25% 生命护盾，受击时护盾优先吸收，本体不掉血',
    bs0.boss && bs0.boss.shield > 0 && bs0.boss.affixes.includes('sugar-shell') && bs0.boss.affixes.includes('frenzy')
      && bs1.boss && bs1.boss.shield === bs0.boss.shield - 40 && bs1.boss.hp === bs0.boss.hp,
    JSON.stringify({ before: bs0.boss, after: bs1.boss }));

  /* ===================== 4. 卡片 / 充能 / 暂停 ===================== */
  await hook(`startWith('peashooter')`);
  await sleep(30);
  const need0 = (await snap()).chargeNeed;
  await hook(`setCharge(${need0 - 1})`);
  const pNow = (await snap()).player;
  await hook(`spawnPickup('pudding', ${Math.round(pNow.x)}, ${Math.round(pNow.y)})`);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'card'`, 2500);
  const cardState = await snap();
  const cardMeta = await js(`[...document.querySelectorAll('[data-card-id]')].map((c) => ({ id: c.dataset.cardId, bond: Boolean(c.querySelector('.mod-toybox-card-bond')), ex: Boolean(c.querySelector('.mod-toybox-card-exclusive')) }))`);
  check('拾取充能布丁充满后自动弹出三选一（停止战斗），卡片带羁绊进度提醒，且不会出现其他枪专属卡',
    cardState.phase === 'card' && cardState.choices?.length === 3
      && cardMeta.length === 3 && cardMeta.some((c) => c.bond)
      && cardMeta.every((c) => { const card = CARD_MAP[c.id]; return !card.exclusive || card.exclusive === 'peashooter'; }),
    JSON.stringify({ phase: cardState.phase, cardMeta }));
  const rerollGuard = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    const rb = document.querySelector('[data-card-reroll]');
    if (!rb) return { missing: true };
    rb.click();
    const card = document.querySelector('[data-card-id]');
    card.click();
    const s = h.snapshot();
    return { phase: s.phase, cards: s.totalCards, locked: s.cardLocked, reroll: s.freeRerollUsed, disabled: rb.disabled, offers: s.supplyOffers, choices: s.choices.length };
  })()`);
  check('v4 P0：免费重抽按钮刷新三选一并标记已用；弹卡 280ms 锁期间点击卡片不会误选',
    rerollGuard.phase === 'card' && rerollGuard.cards === 0 && rerollGuard.locked === true
      && rerollGuard.reroll === true && rerollGuard.disabled === true && rerollGuard.choices === 3,
    JSON.stringify(rerollGuard));
  await sleep(330);
  await js(`document.querySelector('[data-card-id]').click()`);
  await sleep(150);
  const afterCard = await snap();
  check('选卡后回到战斗：补给卡 +1、充能清零、下一张需求 +2',
    afterCard.phase === 'playing' && totalCardCount(afterCard.upgrades) === 1 && afterCard.player.charge === 0 && afterCard.chargeNeed === need0 + 2,
    JSON.stringify({ phase: afterCard.phase, cards: totalCardCount(afterCard.upgrades), charge: afterCard.player.charge, need: afterCard.chargeNeed }));

  await hook(`fillCards()`);
  const filled = await snap();
  const filledCount = totalCardCount(filled.upgrades);
  await hook(`maxCharge()`);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'card'`, 2000);
  const recDom = await js(`[...document.querySelectorAll('.mod-toybox-card')].map((c) => c.textContent)`);
  const recState = await snap();
  check('补给卡达到上限 12 张后：充能满改为弹出恢复补给（回血/护盾/加速/补弹）',
    filledCount === 12 && recState.phase === 'card' && recState.choices?.length === 3
      && recState.choices.every((c) => ['refill-heal', 'refill-shield', 'refill-speed', 'refill-ammo'].includes(c.cardId))
      && recDom.some((txt) => txt.includes('恢复补给')),
    JSON.stringify({ filledCount, choices: recState.choices }));
  await sleep(330);
  await js(`document.querySelector('[data-card-id]').click()`);
  await sleep(120);
  const afterRec = await snap();
  check('恢复补给不占补给上限（卡数仍为 12）并回到战斗', afterRec.phase === 'playing' && totalCardCount(afterRec.upgrades) === 12, JSON.stringify({ phase: afterRec.phase, cards: totalCardCount(afterRec.upgrades) }));

  const recNeeds = [];
  let recLast = afterRec;
  for (let i = 0; i < 5; i += 1) {
    await hook('maxCharge()');
    await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'card'`, 2000);
    const st = await snap();
    recNeeds.push(st.chargeNeed);
    await sleep(330);
    await js(`document.querySelector('[data-card-id]').click()`);
    await sleep(100);
    recLast = await snap();
  }
  check('v4 满卡后多次恢复补给需求逐档提高 40→48→56→64→72 并封顶，恢复次数累计',
    recNeeds.join(',') === '40,48,56,64,72' && recLast.phase === 'playing'
      && recLast.recoveryCount === 6 && recLast.chargeNeed === 72,
    JSON.stringify({ recNeeds, recoveryCount: recLast.recoveryCount, chargeNeed: recLast.chargeNeed, phase: recLast.phase }));

  // 暂停：已选卡列表 + 羁绊 + 三个按钮同层 + 查看图鉴
  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`addCard('light-soles')`);
  await hook(`addCard('ghost-candy')`);
  await hook(`addCard('big-bean')`);
  await hook(`addSpecial('demon-pact')`);
  await click('[data-pause]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'paused'`, 2000);
  const pauseInfo = await js(`(() => {
    const p = document.querySelector('.mod-toybox-panel-pause');
    const btns = [...p.querySelectorAll('.mod-toybox-panel-actions .mod-toybox-btn')].map((b) => ({ text: b.textContent.trim(), parent: b.parentElement.className, top: Math.round(b.getBoundingClientRect().top) }));
    return { text: p.textContent, btns, chips: p.querySelectorAll('.mod-toybox-bond-chip').length };
  })()`);
  check('暂停面板：显示全部已选补给卡、天使/恶魔卡与卡片羁绊；继续闯关/查看图鉴/返回准备同层排列',
    (await snap()).phase === 'paused' && pauseInfo.text.includes('跳跳糖鞋') && pauseInfo.text.includes('幽灵糖') && pauseInfo.text.includes('大号糖豆')
      && pauseInfo.text.includes('血肉契约') && pauseInfo.text.includes('灵异茶会') && pauseInfo.chips >= 1
      && ['继续闯关', '查看图鉴', '返回准备'].every((label) => pauseInfo.btns.some((b) => b.text === label))
      && pauseInfo.btns.every((b) => b.parent === pauseInfo.btns[0].parent),
    JSON.stringify(pauseInfo.btns));

  await click('[data-pause-codex]');
  await sleep(150);
  const pcOverlay = (await snap()).overlays;
  await js(`document.querySelector('[data-codex-tab="bonds"]').click()`);
  await sleep(80);
  const codexAfterPlay = { overlay: pcOverlay.codex, pause: pcOverlay.pause, text: await js(`document.querySelector('[data-codex-summary]').textContent`) };
  await click('[data-codex-close]');
  await sleep(100);
  const backPause = (await snap()).overlays;
  await click('[data-resume]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'playing'`, 2000);
  check('暂停中打开图鉴并关闭后回到暂停面板，继续闯关恢复战斗；图鉴记录已收集内容',
    codexAfterPlay.overlay === true && codexAfterPlay.pause === true && backPause.pause === true && backPause.codex === false
      && /枪械 [1-9]\/8/.test(codexAfterPlay.text) && /卡片 [1-9]\d*\/56/.test(codexAfterPlay.text) && /羁绊 [1-9]\/5/.test(codexAfterPlay.text),
    JSON.stringify(codexAfterPlay));

  /* ===================== 5. Boss 天使 / 恶魔与无限推进 ===================== */
  await hook(`startWith('peashooter')`);
  await sleep(30);
  let st = await snap();
  let guard = 0;
  while (st.wave < 10 && guard < 20) {
    guard += 1;
    if (st.phase === 'playing') await hook('skipWave()');
    await sleep(90);
    st = await snap();
    if (st.phase === 'portal') { await portalNext(); st = await snap(); }
    if (st.phase === 'card') { await sleep(330); await js(`document.querySelector('[data-card-id]')?.click()`); await sleep(100); st = await snap(); }
  }
  await waitFor(`Boolean(document.querySelector('.mod-toybox-root').__toybox.snapshot().boss)`, 3000);
  st = await snap();
  check('第 10 波为 Boss 波：改造 Boss 登场，Boss 血条显示且带阶段信息',
    st.wave === 10 && st.waveKind === 'boss' && st.boss !== null && st.overlays.boss === true,
    JSON.stringify({ wave: st.wave, kind: st.waveKind, boss: st.boss }));
  await hook('killBoss()');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'special'`, 2500);
  const specialDom = await js(`[...document.querySelectorAll('[data-special-idx]')].map((b) => b.textContent)`);
  const specialSkip = await js(`({ skip: Boolean(document.querySelector('[data-special-skip]')), note: document.querySelector('[data-special-note]')?.textContent || '' })`);
  const specialSnap = await snap();
  check('击败 Boss 额外弹出天使 / 恶魔二选一（恰 1 张天使 + 1 张恶魔），并带神魔上限提示与跳过按钮',
    specialSnap.phase === 'special' && specialDom.length === 2
      && specialDom.some((txt) => txt.includes('天使')) && specialDom.some((txt) => txt.includes('恶魔'))
      && specialSkip.skip === true && /神魔契约\s*\d\/3/.test(specialSkip.note.replace(/\s+/g, ' ').replace('神魔契约 ', '神魔契约 ')),
    JSON.stringify({ specialDom, specialSkip }));
  const cardsBeforeSpecial = totalCardCount(specialSnap.upgrades);
  await js(`document.querySelectorAll('[data-special-idx]')[0].click()`);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'portal'`, 2500);
  await sleep(120);
  const afterSpecial = await snap();
  check('选择天使/恶魔卡后记入本局特殊构筑、不占 12 张补给卡名额，并回到传送门',
    afterSpecial.phase === 'portal' && afterSpecial.specials.length === 1 && afterSpecial.specialPicked === 1
      && totalCardCount(afterSpecial.upgrades) === cardsBeforeSpecial,
    JSON.stringify({ specials: afterSpecial.specials, cards: totalCardCount(afterSpecial.upgrades) }));

  /* ===================== 5.5 v4 修复 / 机制 / 图鉴 / 音频 ===================== */
  await hook(`startWith('gum-bubbler')`);
  await sleep(30);
  await hook(`killAll()`);
  await hook(`setPlayerPos(24, 108)`);
  await tap(4, 108);
  await sleep(420);
  const gumEdge = await snap();
  check('v4 巨型泡泡糖撞舞台边界安全爆开不卡死：仍在战斗并生成减速黏胶区',
    gumEdge.phase === 'playing' && gumEdge.gumZoneCount >= 1,
    JSON.stringify({ phase: gumEdge.phase, gumZoneCount: gumEdge.gumZoneCount }));

  await hook(`startWith('toffee-rifle')`);
  await sleep(40);
  await hook(`killAll()`);
  const burstArena = (await snap()).arena;
  const burstY = findClearHorizontal(burstArena, 60, 330) || 104;
  await hook(`setPlayerPos(50, ${burstY})`);
  await sleep(20);
  const burstMag = (await snap()).player.magazine;
  await dispatchCanvas('pointermove', 330, burstY, 0);
  await sleep(20);
  await dispatchCanvas('pointerdown', 330, burstY, 0);
  await sleep(28);
  const burstEarly = await snap();
  await dispatchCanvas('pointerup', 330, burstY, 0);
  await sleep(240);
  const burstLate = await snap();
  check('v4 太妃糖步枪三连发间隔 0.09s：一次开火只耗 1 发，先出 1 发排队 2 发后再补出 2 发',
    burstEarly.phase === 'playing' && burstEarly.player.ammo === burstMag - 1
      && burstEarly.player.burstQueueLength === 2 && burstEarly.bulletCount === 1
      && burstLate.player.burstQueueLength === 0 && burstLate.bulletCount >= 3,
    JSON.stringify({ ammo: [burstMag, burstEarly.player.ammo], early: { q: burstEarly.player.burstQueueLength, b: burstEarly.bulletCount }, late: { q: burstLate.player.burstQueueLength, b: burstLate.bulletCount } }));

  await hook(`startWith('mint-laser')`);
  await sleep(30);
  await hook(`killAll()`);
  const laserArena = (await snap()).arena;
  const laserY = findClearHorizontal(laserArena, 70, 290) || 104;
  await hook(`setPlayerPos(26, ${laserY})`);
  await hook(`spawnEnemy('cannon', 120, ${laserY}, { hpMult: 40 })`);
  await hook(`spawnEnemy('cannon', 178, ${laserY}, { hpMult: 40 })`);
  await hook(`spawnEnemy('cannon', 236, ${laserY}, { hpMult: 40 })`);
  await sleep(40);
  const laserBefore = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x);
  await fireOnce(236, laserY, 0.5);
  const laserAfter = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x);
  const laserLoss = laserBefore.map((b, i) => b.hp - (laserAfter[i]?.hp ?? 0));
  check('v4 薄荷激光穿透 3 个排排敌人：后续命中也正确受伤并按 0.8 衰减（100%/80%/64%）',
    laserLoss.length === 3 && laserLoss.every((d) => d > 0)
      && laserLoss[1] > laserLoss[0] * 0.62 && laserLoss[1] < laserLoss[0] * 0.96
      && laserLoss[2] > laserLoss[1] * 0.62 && laserLoss[2] < laserLoss[1] * 0.96
      && laserLoss[2] >= laserLoss[0] * 0.45,
    JSON.stringify({ laserY, laserLoss }));

/* ===================== 5.6 v5 Boss 血条 / 泡泡糖 / 元素卡 ===================== */
  const elementStats = computeStats({
    'acid-candy': { count: 2, total: 2 },
    'zap-candy': { count: 2, total: 2 },
    'frost-candy': { count: 2, total: 2 },
    'blaze-candy': { count: 1, total: 1 },
    'rainbow-dust': { count: 2, total: 2 }
  }, 'gum-bubbler', []);
  check('v5 元素卡：酸雨/雷电/冰晶/爆辣/彩虹元素霜进入 49 卡池，等级/元素增幅/泡泡爆炸比例可计算',
    CARDS.length === 49
      && ['acid-candy', 'zap-candy', 'frost-candy', 'blaze-candy', 'rainbow-dust'].every((cid) => Boolean(CARD_MAP[cid]) && Boolean(CARD_ICON_MAPS[CARD_MAP[cid].icon]))
      && elementStats.poisonLevel === 2 && elementStats.thunderLevel === 2 && elementStats.iceLevel === 2 && elementStats.fireLevel === 1
      && elementStats.elementPower === 1.5 && elementStats.gumBurstRatio === 0.35
      && computeStats({}, 'peashooter', []).gumBurstRatio === 0
      && CARD_MAP['acid-candy'].effectText(1).includes('12%') && CARD_MAP['zap-candy'].effectText(1).includes('2 名')
      && CARD_MAP['frost-candy'].summaryText(1).includes('3') && CARD_MAP['blaze-candy'].effectText(1).includes('55%')
      && CARD_MAP['rainbow-dust'].summaryText(2).includes('50%'),
    JSON.stringify({ cards: CARDS.length, elementStats }));

  const resetDuel = async (weaponId, cards = []) => {
    await hook(`startWith('${weaponId}')`);
    await sleep(30);
    await hook('killAll()');
    for (const cid of cards) await hook(`addCard('${cid}')`);
    await sleep(20);
  };
  const cannonByX = async () => (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x || a.y - b.y);

  await resetDuel('peashooter');
  const bossBarLayout = await js(`(() => {
    const bar = document.querySelector('[data-boss]');
    const root = document.querySelector('.mod-toybox-root');
    const hadHidden = bar.hidden;
    bar.hidden = true;
    const h1 = root.getBoundingClientRect().height;
    bar.hidden = false;
    const h2 = root.getBoundingClientRect().height;
    const cs = getComputedStyle(bar);
    const r = bar.getBoundingClientRect();
    const pf = bar.parentElement.getBoundingClientRect();
    const inPlayfield = bar.parentElement.classList.contains('mod-toybox-playfield');
    bar.hidden = hadHidden;
    return { h1: Math.round(h1 * 100) / 100, h2: Math.round(h2 * 100) / 100, position: cs.position, inPlayfield, inside: r.top >= pf.top - 1 && r.bottom <= pf.bottom + 1 };
  })()`);
  check('v5 Boss 血条改为舞台内 absolute 浮层：显示/隐藏不改变页面高度，不再引发滚动跳动',
    bossBarLayout.inPlayfield && bossBarLayout.position === 'absolute'
      && Math.abs(bossBarLayout.h1 - bossBarLayout.h2) < 0.5 && bossBarLayout.inside,
    JSON.stringify(bossBarLayout));

  /* ---- 泡泡糖枪：直击 + 泡泡爆炸范围伤害；穿透与反射卡片正确交互 ---- */
  await resetDuel('gum-bubbler');
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 30 })`);
  await hook(`spawnEnemy('cannon', 204, 124, { hpMult: 30 })`);
  await sleep(40);
  const gumBefore = await cannonByX();
  await tap(184, 40);
  await sleep(260);
  const gumAfter = await cannonByX();
  const gumSnap = await snap();
  const gumLoss = gumBefore.map((e, i) => e.hp - (gumAfter[i]?.hp ?? 0));
  const gumSlow = gumAfter[1]?.slowTimer || 0;
  check('v5 泡泡糖枪：直击 8 点 + 泡泡爆炸较低范围伤害（约 35%），范围内敌人同时被减速',
    gumBefore.length === 2 && gumAfter.length === 2
      && gumLoss[0] >= 10 && gumLoss[1] >= 2 && gumLoss[1] <= 5 && gumLoss[0] > gumLoss[1] * 2
      && gumSnap.gumZoneCount >= 1 && gumSlow > 0,
    JSON.stringify({ gumLoss, gumSlow, gumZoneCount: gumSnap.gumZoneCount }));

  await resetDuel('gum-bubbler', ['pierce-candy']);
  await hook(`spawnEnemy('cannon', 184, 128, { hpMult: 30 })`);
  await hook(`spawnEnemy('cannon', 184, 106, { hpMult: 30 })`);
  await sleep(40);
  const gumPierceBefore = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.y - b.y);
  await tap(184, 40);
  await sleep(420);
  const gumPierceAfter = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.y - b.y);
  const lossFar = gumPierceBefore[0].hp - gumPierceAfter[0].hp;
  const lossNear = gumPierceBefore[1].hp - gumPierceAfter[1].hp;
  const gumPierceSnap = await snap();
  check('v5 泡泡糖枪 + 穿透糖针：穿过首个敌人继续命中第二个，穿透耗尽后才爆炸',
    gumPierceBefore.length === 2 && gumPierceAfter.length === 2
      && lossNear >= 9 && lossFar >= 7 && gumPierceSnap.gumZoneCount >= 1,
    JSON.stringify({ lossNear, lossFar, gumZoneCount: gumPierceSnap.gumZoneCount }));

  await resetDuel('gum-bubbler', ['bouncy-bean']);
  await hook(`setPlayerPos(340, 110)`);
  await sleep(20);
  await tap(356, 110);
  await sleep(180);
  const gumBounceSnap = await snap();
  const bouncingGum = gumBounceSnap.bullets.find((b) => b.kind === 'gum');
  check('v5 泡泡糖枪 + 弹力软糖：撞墙先反弹消耗弹力次数，不立刻在墙面爆开',
    Boolean(bouncingGum) && bouncingGum.bounce === 0 && gumBounceSnap.gumZoneCount === 0,
    JSON.stringify({ bouncingGum, gumZoneCount: gumBounceSnap.gumZoneCount }));

  /* ---- 其他枪支与穿透/反射卡片回归 ---- */
  await resetDuel('peashooter', ['pierce-candy']);
  await hook(`spawnEnemy('cannon', 184, 128, { hpMult: 30 })`);
  await hook(`spawnEnemy('cannon', 184, 106, { hpMult: 30 })`);
  await sleep(40);
  const peaPierceBefore = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.y - b.y);
  await tap(184, 40);
  await sleep(360);
  const peaPierceAfter = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.y - b.y);
  const peaNear = peaPierceBefore[1].hp - peaPierceAfter[1].hp;
  const peaFar = peaPierceBefore[0].hp - peaPierceAfter[0].hp;
  check('v5 普通枪 + 穿透糖针：穿透后续目标正常受伤并衰减', peaNear >= 6 && peaFar >= 4 && peaFar < peaNear,
    JSON.stringify({ peaNear, peaFar }));

  await resetDuel('peashooter', ['bouncy-bean']);
  await hook(`setPlayerPos(340, 110)`);
  await sleep(20);
  await tap(356, 110);
  await sleep(180);
  const peaBounceSnap = await snap();
  check('v5 普通枪 + 弹力软糖：撞墙反弹后保持飞行并消耗反弹次数',
    peaBounceSnap.bulletCount >= 1 && peaBounceSnap.bullets.some((b) => b.bounce === 0),
    JSON.stringify({ bullets: peaBounceSnap.bullets }));

  /* ---- 元素卡实战：毒 / 雷 / 冰 / 火 ---- */
  await resetDuel('peashooter', ['acid-candy']);
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 30 })`);
  await sleep(40);
  const poisonBefore = (await cannonByX())[0];
  await tap(184, 40);
  await sleep(280);
  const poisonMid = (await cannonByX())[0];
  await sleep(1200);
  const poisonLate = (await cannonByX())[0];
  check('v5 酸雨软糖：命中后持续 3 秒掉血，每 0.5 秒结算一次酸毒伤害',
    poisonBefore && poisonMid && poisonLate
      && poisonBefore.hp - poisonMid.hp >= 6
      && poisonMid.poisonTime > 0 && poisonMid.poisonDps > 0
      && poisonMid.hp - poisonLate.hp >= 1 && poisonLate.poisonTime > 0,
    JSON.stringify({ direct: poisonBefore.hp - poisonMid.hp, dot: poisonMid.hp - poisonLate.hp, poisonTime: poisonMid.poisonTime }));

  await resetDuel('peashooter', ['zap-candy']);
  for (const x of [184, 202, 220, 238, 256]) await hook(`spawnEnemy('cannon', ${x}, 124, { hpMult: 30 })`);
  await sleep(40);
  const zapBefore = await cannonByX();
  await tap(184, 40);
  await sleep(320);
  const zapAfter = await cannonByX();
  const zapLoss = zapBefore.map((e, i) => e.hp - (zapAfter[i]?.hp ?? 0));
  check('v5 跳跳雷电糖：命中后连锁附近最多 2 名敌人，链外敌人不受伤',
    zapBefore.length === 5 && zapAfter.length === 5
      && zapLoss[0] >= 6 && zapLoss[1] >= 2 && zapLoss[2] >= 2 && zapLoss[3] === 0 && zapLoss[4] === 0,
    JSON.stringify({ zapLoss }));

  await resetDuel('peashooter', ['frost-candy']);
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 30 })`);
  await sleep(40);
  const iceBefore = (await cannonByX())[0];
  for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().enemies.some((e) => e.type === 'cannon' && e.freezeTimer > 0)`, 1200);
  const iceAfter = (await cannonByX())[0];
  check('v5 薄荷冰晶糖：命中减速，累计 3 次冻结敌人（冻结期间无法行动）',
    iceBefore && iceAfter && iceAfter.freezeTimer > 0 && iceAfter.slowTimer > 0 && iceAfter.iceStacks === 0
      && iceBefore.hp - iceAfter.hp >= 18,
    JSON.stringify({ hpLoss: iceBefore.hp - iceAfter.hp, freezeTimer: iceAfter.freezeTimer, slowTimer: iceAfter.slowTimer }));

  await resetDuel('peashooter', ['blaze-candy']);
  await hook(`spawnEnemy('cannon', 184, 128, { hpMult: 30 })`);
  await hook(`spawnEnemy('cannon', 204, 128, { hpMult: 30 })`);
  await sleep(40);
  const fireBefore = await cannonByX();
  for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
  await sleep(120);
  const fireMid = await snap();
  const fireMarksNow = fireMid.enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x)[0]?.fireMarks;
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().fireBombs.length === 0`, 1600);
  await sleep(60);
  const fireAfter = await cannonByX();
  const fireNearLoss = fireBefore[0].hp - fireAfter[0].hp;
  const fireSplashLoss = fireBefore[1].hp - fireAfter[1].hp;
  check('v5 爆辣火焰糖：命中 3 次后 0.6 秒延迟爆炸，对附近敌人造成范围伤害',
    fireBefore.length === 2 && fireAfter.length === 2
      && fireMid.fireBombs.length >= 1 && fireMarksNow === 0
      && fireMid.fireBombs[0].timer > 0 && fireMid.fireBombs[0].timer <= 0.6
      && fireSplashLoss >= 3 && fireNearLoss >= 20,
    JSON.stringify({ bombs: fireMid.fireBombs, fireMarksNow, fireNearLoss, fireSplashLoss }));

  /* ===================== 5.7 v6 元素反应 / 内置 CD / 手机专项 ===================== */

  const harmonyStats = computeStats({
    'element-harmony': { count: 2, total: 2 },
    'kindling-wrapper': { count: 1, total: 1 },
    'acid-candy': { count: 1, total: 1 }
  }, 'peashooter', []);
  check('v6 元素配套卡与内置 CD：元素调和糖/引火糖纸进入 49 卡池，卡面标注冷却，CD 常量完整',
    CARDS.length === 49
      && Boolean(CARD_MAP['element-harmony']) && Boolean(CARD_MAP['kindling-wrapper'])
      && Boolean(CARD_ICON_MAPS[CARD_MAP['element-harmony'].icon]) && Boolean(CARD_ICON_MAPS[CARD_MAP['kindling-wrapper'].icon])
      && harmonyStats.elementHarmony === 2 && harmonyStats.fireKindling === true
      && CARD_MAP['element-harmony'].effectText(2).includes('40%')
      && CARD_MAP['kindling-wrapper'].effectText(1).includes('2 次')
      && ['acid-candy', 'zap-candy', 'frost-candy', 'blaze-candy'].every((cid) => CARD_MAP[cid].effectText(1).includes('冷却'))
      && ELEMENT_META.length === 7 && ELEMENT_REACTIONS.length === 3
      && ELEMENT_ICD.poison === 0.5 && ELEMENT_ICD.thunder === 0.35 && ELEMENT_ICD.ice === 0.12
      && ELEMENT_ICD.fire === 0.15 && ELEMENT_ICD.fireLock === 1.8 && ELEMENT_ICD.freezeLock === 1.5
      && ELEMENT_ICD.bossFreezeLock === 2.0 && ELEMENT_ICD.reaction === 0.5,
    JSON.stringify({ cards: CARDS.length, harmonyStats, keys: Object.keys(ELEMENT_ICD) }));

  await resetDuel('peashooter', ['acid-candy', 'zap-candy', 'frost-candy', 'blaze-candy', 'rainbow-dust']);
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 40 })`);
  await sleep(40);
  // 按住开火并在页面内逐帧监听命中瞬间，避免 CDP 往返/定时器节流把 0.12s 冰 ICD 耗尽
  const icdEnemy = await js(`(async () => {
    const c = document.querySelector('[data-canvas]');
    const r = c.getBoundingClientRect();
    const clientX = r.left + (184 / ${WORLD_W}) * r.width;
    const clientY = r.top + (40 / ${WORLD_H}) * r.height;
    const mk = (type, button = 0) => new PointerEvent(type, { bubbles: true, cancelable: true, clientX, clientY, pointerId: 31, pointerType: 'mouse', button });
    c.dispatchEvent(mk('pointermove'));
    c.dispatchEvent(mk('pointerdown'));
    const root = document.querySelector('.mod-toybox-root');
    let found = null;
    for (let i = 0; i < 120; i += 1) {
      await new Promise((res) => requestAnimationFrame(res));
      const e = root.__toybox.snapshot().enemies.find((x) => x.type === 'cannon');
      if (e && e.poisonCd > 0 && e.thunderCd > 0 && e.iceHitCd > 0 && e.fireHitCd > 0) { found = e; break; }
    }
    window.dispatchEvent(mk('pointerup'));
    return found || root.__toybox.snapshot().enemies.find((x) => x.type === 'cannon') || null;
  })()`);
  check('v6 元素效果内置冷却：同一发子弹只触发一次毒/雷/冰/火，敌人身上记录各自 CD',
    icdEnemy && icdEnemy.poisonTime > 0 && icdEnemy.iceSlowTimer > 0 && icdEnemy.fireMarks === 1
      && icdEnemy.poisonCd > 0 && icdEnemy.thunderCd > 0 && icdEnemy.iceHitCd > 0 && icdEnemy.fireHitCd > 0,
    JSON.stringify(icdEnemy && {
      poisonCd: icdEnemy.poisonCd, thunderCd: icdEnemy.thunderCd,
      iceHitCd: icdEnemy.iceHitCd, fireHitCd: icdEnemy.fireHitCd, fireMarks: icdEnemy.fireMarks
    }));

  /* ---- 无限冻结防护：冻结结束后 1.5 秒内无法再次叠层冻结 ---- */
  await resetDuel('peashooter', ['frost-candy']);
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 60 })`);
  await sleep(40);
  for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().enemies.some((e) => e.type === 'cannon' && e.freezeTimer > 0)`, 1200);
  const frozenFirst = (await snap()).enemies.find((e) => e.type === 'cannon');
  await hook(`setEnemyField(0, 'freezeTimer', 0)`);
  await sleep(60);
  for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
  await sleep(80);
  const frozenLocked = (await snap()).enemies.find((e) => e.type === 'cannon');
  await hook(`setEnemyField(0, 'freezeLock', 0)`);
  await sleep(40);
  let frozenAgain = null;
  for (let volley = 0; volley < 3 && !(frozenAgain && frozenAgain.freezeTimer > 0); volley += 1) {
    for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
    await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().enemies.some((e) => e.type === 'cannon' && e.freezeTimer > 0)`, 900);
    frozenAgain = (await snap()).enemies.find((e) => e.type === 'cannon');
  }
  check('v6 防无限冻结：冻结结束后的免冻期拒绝再次叠冰，免冻期结束后才能重新冻结',
    frozenFirst && frozenFirst.freezeTimer > 0 && frozenFirst.freezeLock > 1.5
      && frozenLocked && frozenLocked.freezeTimer === 0 && frozenLocked.iceStacks === 0 && frozenLocked.freezeLock > 0
      && frozenAgain && frozenAgain.freezeTimer > 0,
    JSON.stringify({ first: frozenFirst && { f: frozenFirst.freezeTimer, lock: frozenFirst.freezeLock }, locked: frozenLocked && { f: frozenLocked.freezeTimer, s: frozenLocked.iceStacks, lock: frozenLocked.freezeLock }, again: frozenAgain && frozenAgain.freezeTimer }));

  /* ---- 无限火爆炸防护 + 引火糖纸 2 次点燃 ---- */
  await resetDuel('peashooter', ['blaze-candy', 'kindling-wrapper']);
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 60 })`);
  await sleep(40);
  await tap(184, 40); await sleep(180);
  await tap(184, 40); await sleep(140);
  const kindlingMid = await snap();
  const kindlingEnemy = kindlingMid.enemies.find((e) => e.type === 'cannon');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().fireBombs.length === 0`, 1500);
  await sleep(60);
  for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
  await sleep(60);
  const fireLockedSnap = await snap();
  const fireLockedEnemy = fireLockedSnap.enemies.find((e) => e.type === 'cannon');
  await hook(`setEnemyField(0, 'fireLock', 0)`);
  await sleep(40);
  await tap(184, 40); await sleep(180);
  await tap(184, 40);
  try {
    await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().fireBombs.length === 1`, 1200);
  } catch (error) { /* 由下方断言输出实际状态 */ }
  const fireAgainSnap = await snap();
  check('v6 防无限火爆炸：引火糖纸 2 次命中即点燃，爆炸后锁印记期内不再叠层，锁结束后可重新点燃',
    Boolean(kindlingEnemy) && kindlingMid.fireBombs.length === 1 && kindlingEnemy.fireMarks === 0 && kindlingEnemy.fireLock > 1.5
      && fireLockedEnemy && fireLockedEnemy.fireMarks === 0 && fireLockedSnap.fireBombs.length === 0
      && fireAgainSnap.fireBombs.length === 1,
    JSON.stringify({ kindling: kindlingEnemy && { lock: kindlingEnemy.fireLock, bombs: kindlingMid.fireBombs.length }, lockedFires: fireLockedEnemy && fireLockedEnemy.fireMarks, againBombs: fireAgainSnap.fireBombs.length }));

  /* ---- 元素反应：爆燃 / 融化 / 脆化感电 ---- */
  await resetDuel('peashooter', ['acid-candy', 'blaze-candy']);
  await hook(`spawnEnemy('cannon', 184, 128, { hpMult: 60 })`);
  await hook(`spawnEnemy('cannon', 204, 128, { hpMult: 60 })`);
  await sleep(40);
  const burnBefore = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x);
  for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().fireBombs.length === 0`, 1600);
  await sleep(90);
  const burnSnap = await snap();
  const burnAfter = burnSnap.enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x);
  const burnLossA = burnBefore[0].hp - (burnAfter[0]?.hp ?? 0);
  const burnLossB = burnBefore[1].hp - (burnAfter[1]?.hp ?? 0);
  check('v6 元素反应·爆燃：火焰爆炸消耗目标酸毒并立刻结算剩余毒伤 50%，同时对附近敌人造成溅射',
    burnSnap.reactions.some((r) => r.type === 'burn') && (burnSnap.codex.elements.burn || 0) >= 1
      && burnAfter[0] && burnAfter[0].poisonTime === 0 && burnLossA >= 20 && burnLossB >= 5,
    JSON.stringify({ reactions: burnSnap.reactions, codex: burnSnap.codex.elements, burnLossA, burnLossB, poison: burnAfter[0]?.poisonTime }));

  await resetDuel('peashooter', ['frost-candy', 'blaze-candy']);
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 60 })`);
  await sleep(40);
  const meltBefore = (await snap()).enemies.find((e) => e.type === 'cannon');
  for (let i = 0; i < 3; i += 1) { await tap(184, 40); await sleep(180); }
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().fireBombs.length === 0`, 1600);
  await sleep(70);
  const meltSnap = await snap();
  const meltAfter = meltSnap.enemies.find((e) => e.type === 'cannon');
  const meltLoss = meltBefore.hp - (meltAfter?.hp ?? 0);
  check('v6 元素反应·融化：火焰爆炸命中冻结目标伤害 ×1.5 并解除冻结',
    meltSnap.reactions.some((r) => r.type === 'melt') && (meltSnap.codex.elements.melt || 0) >= 1
      && meltAfter && meltAfter.freezeTimer === 0 && meltLoss >= 24,
    JSON.stringify({ reactions: meltSnap.reactions, codex: meltSnap.codex.elements, meltLoss, freeze: meltAfter?.freezeTimer }));

  await resetDuel('peashooter', ['frost-candy', 'zap-candy']);
  for (const x of [184, 202, 220, 238, 256]) await hook(`spawnEnemy('cannon', ${x}, 124, { hpMult: 60 })`);
  await sleep(40);
  await fireOnce(184, 40, 0.25);
  const brittleBefore = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x);
  await fireOnce(184, 40, 0.25);
  const brittleSnap = await snap();
  const brittleAfter = brittleSnap.enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x);
  const brittleLoss = brittleBefore.map((e, i) => e.hp - (brittleAfter[i]?.hp ?? 0));
  check('v6 元素反应·脆化感电：冰缓目标被雷链命中后雷链额外 +1 跳并附加 2 秒易伤',
    brittleSnap.reactions.some((r) => r.type === 'brittle') && (brittleSnap.codex.elements.brittle || 0) >= 1
      && brittleAfter[0] && brittleAfter[0].vulnTimer > 0 && brittleAfter[0].vulnMult === 1.15
      && brittleLoss[1] > 0 && brittleLoss[2] > 0 && brittleLoss[3] > 0 && brittleLoss[4] === 0,
    JSON.stringify({ reactions: brittleSnap.reactions, brittleLoss, vuln: brittleAfter[0] && { t: brittleAfter[0].vulnTimer, m: brittleAfter[0].vulnMult } }));

  await hook(`openCodex('elements')`);
  await sleep(120);
  const codexElementUi = {
    overlay: (await snap()).overlays.codex,
    items: await js(`document.querySelectorAll('.mod-toybox-codex-item').length`),
    summary: await js(`document.querySelector('[data-codex-summary]').textContent`),
    text: await js(`document.querySelector('.mod-toybox-codex-body').textContent`)
  };
  check('v6 图鉴元素页：4 种基础元素 + 3 条元素反应共 7 项，触发后解锁并更新收集摘要',
    codexElementUi.overlay === true && codexElementUi.items === 7
      && /元素 7\/7/.test(codexElementUi.summary.replace(/\s+/g, ' '))
      && ['爆燃', '融化', '脆化感电', '火 + 毒', '冰 + 雷', '冰 + 火'].every((k) => codexElementUi.text.includes(k)),
    JSON.stringify({ items: codexElementUi.items, summary: codexElementUi.summary }));
  await click('[data-codex-close]');
  await sleep(80);

  const perfHook = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    h.test.setLowFx(true);
    const on = { lowFx: h.snapshot().lowFx, attr: document.querySelector('.mod-toybox-root').dataset.lowfx };
    h.test.setLowFx(false);
    const off = { lowFx: h.snapshot().lowFx, attr: document.querySelector('.mod-toybox-root').dataset.lowfx || '' };
    return { on, off };
  })()`);
  check('v6 手机性能自适应：低帧率降级开关可切换特效档并写入 data-lowfx',
    perfHook.on.lowFx === true && perfHook.on.attr === '1' && perfHook.off.lowFx === false && perfHook.off.attr === '',
    JSON.stringify(perfHook));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  await hook(`killAll()`);
  await hook(`spawnEnemy('clown', 86, 80)`);
  await hook(`spawnEnemy('boss', 184, 48, { affixes: [] })`);
  await sleep(50);
  const codexC = await snap();
  check('v4 敌人/Boss 图鉴自动记录遭遇：clown 与 Boss 变体、词缀',
    (codexC.codex.enemies.clown || 0) >= 1 && Object.keys(codexC.codex.bosses).length >= 1,
    JSON.stringify({ clown: codexC.codex.enemies.clown, bosses: Object.keys(codexC.codex.bosses) }));
  await hook(`openCodex('enemies')`);
  await sleep(120);
  const codexEnemyUi = { overlay: (await snap()).overlays.codex, items: await js(`document.querySelectorAll('.mod-toybox-codex-item').length`), summary: await js(`document.querySelector('[data-codex-summary]').textContent`) };
  await js(`document.querySelector('[data-codex-tab="bosses"]').click()`);
  await sleep(100);
  const codexBossUi = { items: await js(`document.querySelectorAll('.mod-toybox-codex-item').length`), text: await js(`document.querySelector('.mod-toybox-codex-body').textContent`) };
  check('v4 图鉴敌人页 19 项、Boss 页 6 变体 + 8 词缀 = 14 项',
    codexEnemyUi.overlay === true && codexEnemyUi.items === 19 && /敌人\s*\d+\/19/.test(codexEnemyUi.summary.replace(/\s+/g, ' '))
      && codexBossUi.items === 14 && codexBossUi.text.includes('词缀·'),
    JSON.stringify({ codexEnemyUi, bossItems: codexBossUi.items }));
  await click('[data-codex-close]');
  await sleep(80);

  const audioSet = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    h.audio.setSettings({ musicVol: 0.5, sfxVol: 0.4 });
    h.audio.setIntensity(1);
    const a = h.audio.getState();
    h.audio.setSettings({ musicVol: 0.8, sfxVol: 0.9 });
    h.audio.setIntensity(0);
    return a;
  })()`);
  check('v4 P2 音频：音乐/音效独立音量与动态强度层可设置',
    audioSet.musicVol === 0.5 && audioSet.sfxVol === 0.4 && audioSet.intensity === 1,
    JSON.stringify({ musicVol: audioSet.musicVol, sfxVol: audioSet.sfxVol, intensity: audioSet.intensity }));

  await hook(`startWith('peashooter')`);
  await sleep(30);
  const settingsUi = await js(`(() => {
    document.querySelector('[data-pause]')?.click();
    return {
      pause: !document.querySelector('.mod-toybox-pause')?.hidden,
      musicVol: Boolean(document.querySelector('[data-setting-music-vol]')),
      sfxVol: Boolean(document.querySelector('[data-setting-sfx-vol]')),
      stickScale: Boolean(document.querySelector('[data-setting-stick-scale]')),
      opacity: Boolean(document.querySelector('[data-setting-opacity]')),
      damage: Boolean(document.querySelector('[data-setting-damage]')),
      shake: Boolean(document.querySelector('[data-setting-shake]')),
      lowhp: Boolean(document.querySelector('[data-setting-lowhp]'))
    };
  })()`);
  await sleep(80);
  const pauseOpen = (await snap()).phase === 'paused';
  const v6Settings = await js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const shake = document.querySelector('[data-setting-shake]');
    const low = document.querySelector('[data-setting-lowhp]');
    const shakeTexts = [];
    for (let i = 0; i < 3; i += 1) { shake.click(); shakeTexts.push(shake.textContent); }
    const lowBefore = root.dataset.lowhp;
    low.click();
    const lowOff = { data: root.dataset.lowhp, text: low.textContent };
    low.click();
    const lowOn = { data: root.dataset.lowhp, text: low.textContent };
    return { shakeTexts, lowBefore, lowOff, lowOn };
  })()`);
  if (pauseOpen) await click('[data-resume]');
  await sleep(60);
  check('v4 暂停设置：音乐/音效音量、摇杆大小、控件透明度、伤害数字档位控件齐备',
    pauseOpen && settingsUi.musicVol && settingsUi.sfxVol && settingsUi.stickScale && settingsUi.opacity && settingsUi.damage,
    JSON.stringify(settingsUi));
  check('v6 设置增强：屏幕震动 100%→50%→关闭循环、低血量红光可开关并持久化 data-lowhp',
    settingsUi.shake && settingsUi.lowhp
      && v6Settings.shakeTexts.join('|') === '屏幕震动：50%|屏幕震动：关闭|屏幕震动：100%'
      && v6Settings.lowBefore === '1' && v6Settings.lowOff.data === '0' && v6Settings.lowOff.text.includes('关')
      && v6Settings.lowOn.data === '1' && v6Settings.lowOn.text.includes('开'),
    JSON.stringify(v6Settings));

  /* ===================== 6. 手机竖屏 / 横屏 ===================== */
  await setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await goto('game/toybox-blaster', 800);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
  const readMobileLayout = () => js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const stageEl = document.querySelector('.mod-toybox-stage');
    const stage = stageEl.getBoundingClientRect();
    const canvas = document.querySelector('[data-canvas]');
    const snap = root.__toybox.snapshot();
    const inStage = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= stage.left - 1 && r.right <= stage.right + 1 && r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
    };
    const visible = (sel) => {
      const x = document.querySelector(sel);
      if (!x) return false;
      const cs = getComputedStyle(x);
      const r = x.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const buttons = ['[data-pause-btn]', '[data-fullscreen]', '[data-m-sfx]'].map((sel) => {
      const b = document.querySelector(sel);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0 && r.height > 0, inStage: inStage(b) };
    });
    const stickEl = document.querySelector('.mod-toybox-mstick');
    const stick = stickEl ? stickEl.getBoundingClientRect() : null;
    const hudInside = ['.mod-toybox-mtop', '.mod-toybox-mbottom', '.mod-toybox-mwave', '.mod-toybox-mhp', '.mod-toybox-mactions', '.mod-toybox-mstatus', '.mod-toybox-maim'].every((sel) => inStage(document.querySelector(sel)));
    const bars = {
      wave: Boolean(document.querySelector('[data-m-wave]')), remaining: Boolean(document.querySelector('[data-m-remaining]')), score: Boolean(document.querySelector('[data-m-score]')),
      hp: Boolean(document.querySelector('[data-m-hp-fill]')) && Boolean(document.querySelector('[data-m-hp-text]')),
      weapon: Boolean(document.querySelector('[data-m-weapon]')), ammo: Boolean(document.querySelector('[data-m-ammo]')),
      charge: Boolean(document.querySelector('[data-m-charge]')), supply: Boolean(document.querySelector('[data-m-supply]')),
      reload: Boolean(document.querySelector('[data-reload-btn]')) && Boolean(document.querySelector('[data-m-reload]')),
      ult: Boolean(document.querySelector('[data-ult-btn]')) && Boolean(document.querySelector('[data-m-ult-label]'))
    };
    const oldHidden = ['.mod-toybox-topbar', '.mod-toybox-statusbar', '.mod-toybox-hints', '.mod-toybox-controls'].every((sel) => !visible(sel));
    const overflow = ['[data-m-wave]', '[data-m-hp-text]', '.mod-toybox-mactions', '.mod-toybox-mstick', '.mod-toybox-mstatus'].map((sel) => {
      const x = document.querySelector(sel);
      return x ? x.scrollWidth - x.clientWidth : 0;
    });
    const rs = getComputedStyle(root);
    return {
      stage: [Math.round(stage.width), Math.round(stage.height)], ratio: Number((stage.width / Math.max(1, stage.height)).toFixed(3)),
      view: snap.stageSize.view, visible: [snap.stageSize.visibleWidth, snap.stageSize.visibleHeight], world: [snap.stageSize.worldWidth, snap.stageSize.worldHeight],
      backing: [canvas.width, canvas.height], canvasCss: [canvas.clientWidth, canvas.clientHeight], pixelScale: snap.stageSize.pixelScale,
      sticks: document.querySelectorAll('.mod-toybox-stick').length, aimSticks: document.querySelectorAll('[data-stick="aim"]').length,
      stickInStage: inStage(stickEl), stickRect: stick ? [Math.round(stick.left - stage.left), Math.round(stage.bottom - stick.bottom), Math.round(stick.width)] : null,
      buttons, hudInside, bars, oldHidden, overflow,
      hudTexts: {
        wave: document.querySelector('[data-m-wave]')?.textContent || '', score: document.querySelector('[data-m-score]')?.textContent || '',
        hp: document.querySelector('[data-m-hp-text]')?.textContent || '', ammo: document.querySelector('[data-m-ammo]')?.textContent || '',
        charge: document.querySelector('[data-m-charge]')?.textContent || '', supply: document.querySelector('[data-m-supply]')?.textContent || '',
        ult: document.querySelector('[data-m-ult-label]')?.textContent || ''
      },
      rootH: Math.round(root.getBoundingClientRect().height), vh: window.innerHeight, sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      bodyOverflow: getComputedStyle(document.body).overflow, htmlOverflow: getComputedStyle(document.documentElement).overflow,
      rootTouch: rs.touchAction, rootOverscroll: rs.overscrollBehaviorY, canvasTouch: getComputedStyle(canvas).touchAction,
      inputMode: snap.inputMode, touch: snap.touch
    };
  })()`);
  const mReady = await js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const stage = document.querySelector('.mod-toybox-stage').getBoundingClientRect();
    const snap = root.__toybox.snapshot();
    const ult = [...document.querySelectorAll('[data-ult-pick]')].map((b) => b.getBoundingClientRect().height > 0);
    const r = root.getBoundingClientRect();
    const fs = document.querySelector('[data-fullscreen]');
    return { stageW: Math.round(stage.width), stageH: Math.round(stage.height), view: snap.stageSize.view, world: [snap.stageSize.worldWidth, snap.stageSize.worldHeight], sticks: document.querySelectorAll('.mod-toybox-stick').length, rootW: Math.round(r.width), ultVisible: ult.length === 4 && ult.every(Boolean), fullscreenVisible: Boolean(fs) && !fs.hidden && fs.getBoundingClientRect().height > 0, rootH: Math.round(r.height), vh: window.innerHeight, sw: document.documentElement.scrollWidth, iw: window.innerWidth };
  })()`);
  check('手机 390×844 准备页：近方形 382 舞台、4 个大招选择条可见、单摇杆占位、横屏放大按钮可见、无横向溢出、一屏内',
    mReady.ultVisible && mReady.fullscreenVisible && mReady.stageW >= 380 && mReady.stageH >= 360
      && Math.abs(mReady.stageW - mReady.stageH) <= 8 && mReady.view === 'square'
      && mReady.world[0] === 368 && mReady.world[1] === 207 && mReady.sticks === 1 && mReady.rootW >= 388
      && mReady.sw <= mReady.iw && mReady.rootH <= mReady.vh,
    JSON.stringify(mReady));
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3000);
  await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(250);
  const mPlay = await readMobileLayout();
  check('手机 390×844 游玩：近方形 382 大舞台（宽度不窄于旧版）、单移动摇杆、叠层 HUD 全在舞台内、三枚 44×44 按钮、无溢出/滚动穿透',
    mPlay.stage[0] >= 380 && mPlay.stage[1] >= 360 && Math.abs(mPlay.stage[0] - mPlay.stage[1]) <= 8
      && mPlay.ratio >= 0.92 && mPlay.ratio <= 1.08 && mPlay.view === 'square'
      && mPlay.visible[0] === 204 && mPlay.visible[1] === 204 && mPlay.backing[0] === 408 && mPlay.backing[1] === 408
      && mPlay.world[0] === 368 && mPlay.world[1] === 207
      && mPlay.sticks === 1 && mPlay.aimSticks === 0 && mPlay.stickInStage && mPlay.stickRect && mPlay.stickRect[0] >= 6 && mPlay.stickRect[1] >= 6
      && Object.values(mPlay.bars).every(Boolean) && mPlay.oldHidden && mPlay.hudInside
      && mPlay.buttons.every((b) => b && b.visible && b.inStage && b.w >= 44 && b.h >= 44)
      && mPlay.overflow.every((v) => v <= 0)
      && /^\d+$/.test(mPlay.hudTexts.wave) && /^\d{6}$/.test(mPlay.hudTexts.score) && /\/100/.test(mPlay.hudTexts.hp)
      && mPlay.sw <= mPlay.iw && mPlay.rootH <= mPlay.vh
      && mPlay.htmlOverflow === 'hidden' && mPlay.bodyOverflow === 'hidden'
      && mPlay.rootTouch === 'none' && mPlay.rootOverscroll === 'none' && mPlay.canvasTouch === 'none'
      && mPlay.touch === true && mPlay.inputMode === 'touch',
    JSON.stringify(mPlay));

  /* ---- v7 移动端单摇杆 / 自动锁敌 / 摄像机 / 视口刷怪 ---- */
  await hook(`freezeWaveSpawns()`);
  await hook(`killAll()`);
  await hook(`setPlayerPos(184, 110, true)`);
  await hook(`spawnEnemy('cannon', 230, 110, { hpMult: 200 })`);
  await hook(`setEnemyField(0, 'timer', 999)`);
  await sleep(420);
  const auto0 = await snap();
  const autoEnemy0 = auto0.enemies.find((e) => e.type === 'cannon');
  const aimTextIdle = await js(`document.querySelector('[data-m-aim-state]').textContent`);
  check('v7 移动端自动锁敌：摇杆静止时锁定屏幕内敌人并自动开火，HUD 显示锁定状态',
    Boolean(autoEnemy0) && auto0.autoAim.active === true && auto0.autoAim.targetId === autoEnemy0.id
      && Math.hypot(auto0.autoAim.x - autoEnemy0.x, auto0.autoAim.y - autoEnemy0.y) <= 6
      && auto0.shots > 0 && auto0.camera.x === 82 && auto0.camera.w === 204 && auto0.camera.h === 204
      && aimTextIdle.includes('自动锁敌'),
    JSON.stringify({ auto: auto0.autoAim, enemy: autoEnemy0 && { id: autoEnemy0.id, x: autoEnemy0.x, y: autoEnemy0.y }, shots: auto0.shots, text: aimTextIdle, cam: auto0.camera }));

  const stickCenter = await js(`(() => { const r = document.querySelector('.mod-toybox-mstick').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  const beforeMove = await snap();
  await t.touch('touchStart', [{ x: stickCenter.x, y: stickCenter.y, id: 1 }]);
  await t.touch('touchMove', [{ x: stickCenter.x + 32, y: stickCenter.y, id: 1 }]);
  await sleep(150);
  const moveA = await snap();
  await sleep(330);
  const moveB = await snap();
  const aimTextMove = await js(`document.querySelector('[data-m-aim-state]').textContent`);
  check('v7 单摇杆移动：推动摇杆时停火并显示移动停火，主角右移时镜头平滑跟随且地图保持长方形不越界',
    moveB.player.moving === true && moveB.autoAim.moving === true && moveB.autoAim.active === false
      && moveB.shots === moveA.shots
      && moveB.player.x > beforeMove.player.x + 4
      && moveA.camera.x > beforeMove.camera.x + 0.2 && moveB.camera.x > moveA.camera.x + 1
      && moveA.camera.x < beforeMove.camera.x + 40
      && moveB.camera.x <= moveB.camera.maxX + 0.01 && moveB.camera.x + moveB.camera.w <= 368.01
      && moveB.camera.w === 204 && moveB.camera.h === 204 && moveB.camera.maxX === 164
      && moveB.sticks.move.active === true && aimTextMove.includes('移动停火'),
    JSON.stringify({ before: beforeMove.camera.x, a: moveA.camera.x, b: moveB.camera.x, player: [beforeMove.player.x, moveB.player.x], shots: [beforeMove.shots, moveA.shots, moveB.shots], text: aimTextMove }));

  await t.touch('touchEnd', []);
  await sleep(430);
  const released = await snap();
  const aimTextReleased = await js(`document.querySelector('[data-m-aim-state]').textContent`);
  check('v7 松开摇杆回中后恢复自动锁敌开火',
    released.sticks.move.active === false && released.player.moving === false
      && released.autoAim.active === true && released.autoAim.targetId === autoEnemy0.id
      && released.shots > moveB.shots && aimTextReleased.includes('自动锁敌'),
    JSON.stringify({ auto: released.autoAim, shots: released.shots, prev: moveB.shots, text: aimTextReleased }));

  await hook(`setPlayerPos(340, 110, true)`);
  await sleep(70);
  const edgeR = await snap();
  await hook(`setPlayerPos(22, 110, true)`);
  await sleep(70);
  const edgeL = await snap();
  check('v7 摄像机水平/垂直夹紧：主角到达左右边界时镜头贴边不露空白，地图仍为 368×207 长方形',
    edgeR.camera.x === 164 && edgeR.camera.x === edgeR.camera.maxX && edgeR.camera.x + edgeR.camera.w === 368
      && edgeR.camera.y >= 0 && edgeR.camera.y <= edgeR.camera.maxY && edgeR.camera.maxY === 3
      && edgeL.camera.x === 0 && edgeL.camera.maxX === 164
      && edgeL.camera.y >= 0 && edgeL.camera.y <= edgeL.camera.maxY
      && edgeR.camera.w === 204 && edgeR.camera.h === 204,
    JSON.stringify({ right: edgeR.camera, left: edgeL.camera }));

  await hook(`killAll()`);
  await hook(`setPlayerPos(340, 110, true)`);
  await sleep(40);
  await hook(`spawnEnemy('cannon', 30, 110, { hpMult: 999 })`);
  await hook(`setEnemyField(0, 'timer', 999)`);
  await sleep(80);
  const off0 = await snap();
  const offId = off0.enemies[0] && off0.enemies[0].id;
  await sleep(380);
  const off1 = await snap();
  const aimOffText = await js(`document.querySelector('[data-m-aim-state]').textContent`);
  check('v7 自动锁敌只锁屏幕内目标：屏幕外敌人不锁定、不射击，HUD 回待机',
    off1.camera.x === 164 && Boolean(offId) && off1.enemies.some((e) => e.id === offId)
      && off1.autoAim.active === false && off1.autoAim.targetId === 0
      && off1.shots === off0.shots && aimOffText.includes('待机'),
    JSON.stringify({ cam: off1.camera, offId, auto: off1.autoAim, shots: [off0.shots, off1.shots], text: aimOffText }));

  await hook(`spawnEnemy('cannon', 350, 100, { hpMult: 999 })`);
  await hook(`setEnemyField(1, 'timer', 999)`);
  await sleep(360);
  const on1 = await snap();
  const visibleEnemy = on1.enemies.find((e) => e.x > 340);
  const aimOnText = await js(`document.querySelector('[data-m-aim-state]').textContent`);
  check('v7 屏幕内目标出现后自动锁定并朝其开火（瞄准方向指向屏幕内目标，不朝屏幕外乱射）',
    Boolean(visibleEnemy) && on1.autoAim.active === true && on1.autoAim.targetId === visibleEnemy.id
      && on1.autoAim.targetId !== offId && on1.shots > off1.shots
      && Math.cos(on1.player.aimAngle) > 0.5 && Math.sin(on1.player.aimAngle) <= 0.05
      && (aimOnText.includes('自动锁敌') || aimOnText.includes('换弹')),
    JSON.stringify({ auto: on1.autoAim, visible: visibleEnemy && { id: visibleEnemy.id, x: visibleEnemy.x, y: visibleEnemy.y }, offId, shots: [off1.shots, on1.shots], aim: on1.player.aimAngle, text: aimOnText }));

  await hook(`killAll()`);
  await hook(`setPlayerPos(330, 110, true)`);
  await sleep(40);
  for (let i = 0; i < 6; i += 1) await hook(`spawnEnemy('spring', undefined, undefined, { hpMult: 999 })`);
  await hook(`spawnPickup('strawberry', 166, 60)`);
  const spawned = await snap();
  const camSpawn = spawned.camera;
  const spawnPtsOk = spawned.enemies.length === 6 && spawned.enemies.every((e) =>
    e.x >= camSpawn.x && e.x <= camSpawn.x + camSpawn.w && e.y >= camSpawn.y && e.y <= camSpawn.y + camSpawn.h
    && !inObstacle(e.x, e.y, 0, spawned.obstacles, e.radius || 0));
  const spawnPickup = spawned.pickups.find((pk) => pk.kind === 'strawberry');
  check('v7 移动端窄视口刷怪/掉落收束在当前镜头内且不落在障碍里',
    spawnPtsOk && Boolean(spawnPickup)
      && spawnPickup.x >= camSpawn.x && spawnPickup.x <= camSpawn.x + camSpawn.w
      && spawnPickup.y >= camSpawn.y && spawnPickup.y <= camSpawn.y + camSpawn.h,
    JSON.stringify({ cam: camSpawn, enemies: spawned.enemies.map((e) => [Math.round(e.x), Math.round(e.y), e.radius]), pickup: spawnPickup }));

  await hook(`killAll()`);
  await hook(`spawnEnemy('cannon', 30, 30, { hpMult: 999 })`);
  await hook(`setEnemyField(0, 'timer', 999)`);
  await hook(`setPlayerPos(22, 185, true)`);
  await sleep(120);
  const dodgeLeft = await js(`(() => { const r = document.querySelector('.mod-toybox-root'); return { cls: r.className, sx: r.__toybox.snapshot().player.x, stage: r.__toybox.snapshot().camera }; })()`);
  await hook(`setPlayerPos(184, 22, true)`);
  await sleep(120);
  const dodgeTop = await js(`(() => { const r = document.querySelector('.mod-toybox-root'); return { cls: r.className }; })()`);
  check('v7 主角走到摇杆/顶部 HUD 常驻区时自动淡出对应 HUD 面板（底部左 / 顶部中）',
    /hud-dodge-left/.test(dodgeLeft.cls) && /hud-dodge-top-mid/.test(dodgeTop.cls),
    JSON.stringify({ left: dodgeLeft, top: dodgeTop }));

  await hook(`setPlayerPos(184, 110, true)`);
  await hook(`maxCharge()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'card'`, 2500);
  await sleep(360);
  const mCardPick = await js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const modal = document.querySelector('[data-card-modal]');
    const panel = modal.querySelector('.mod-toybox-panel-card').getBoundingClientRect();
    const cards = [...document.querySelectorAll('[data-card-list] .mod-toybox-card')];
    const rows = new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top))).size;
    const first = cards[0].getBoundingClientRect();
    const hit = document.elementFromPoint(first.left + first.width / 2, first.top + first.height / 2);
    return { open: !modal.hidden, inRoot: root.contains(modal), cards: cards.length, rows, panelW: Math.round(panel.width), panelTop: Math.round(panel.top), panelBottom: Math.round(panel.bottom), vh: window.innerHeight, hitCard: Boolean(hit && hit.closest('[data-card-list] .mod-toybox-card')), sw: document.documentElement.scrollWidth, iw: window.innerWidth };
  })()`);
  check('手机 390×844 竖屏抽卡弹层：挂载在 root 内、单列三张卡可点、面板不超出屏幕、无横向溢出',
    mCardPick.open && mCardPick.inRoot && mCardPick.cards === 3 && mCardPick.rows === 3
      && mCardPick.panelW <= 390 && mCardPick.panelTop >= 0 && mCardPick.panelBottom <= mCardPick.vh + 1 && mCardPick.hitCard
      && mCardPick.sw <= mCardPick.iw,
    JSON.stringify(mCardPick));
  await js(`document.querySelector('[data-card-list] .mod-toybox-card').click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 2500);
  await hook(`killAll()`);
  const lowHpBefore = (await snap()).player.hp;
  await hook(`damagePlayer(${Math.floor(lowHpBefore - 10)}, true)`);
  await sleep(260);
  const lowHpUi = await js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const pf = document.querySelector('.mod-toybox-playfield');
    return { cls: root.classList.contains('is-lowhp'), data: root.dataset.lowhp, opacity: getComputedStyle(pf, '::after').opacity };
  })()`);
  check('v6 低血量红光：HP 低于 30% 时舞台内侧出现红色暗角且可由设置开关控制',
    lowHpUi.cls === true && lowHpUi.data === '1' && Number(lowHpUi.opacity) >= 0.45,
    JSON.stringify(lowHpUi));
  await hook(`setUltEnergy(100)`);
  await sleep(100);
  const mUltReady = await js(`document.querySelector('[data-ult-btn]').classList.contains('is-ready')`);
  await click('[data-ult-btn]');
  await sleep(180);
  const mAfterUlt = await snap();
  check('手机端大招按钮：满能量高亮，点击可释放并进入冷却', mUltReady === true && mAfterUlt.ult.used === 1 && mAfterUlt.ult.cooldown > 0, JSON.stringify(mAfterUlt.ult));
  await click('[data-pause-btn]');
  await sleep(120);
  await click('[data-pause-codex]');
  await sleep(150);
  const mCodex = await js(`(() => { const p = document.querySelector('.mod-toybox-panel-codex').getBoundingClientRect(); const body = document.querySelector('[data-codex-body]'); return { open: !document.querySelector('[data-codex-modal]').hidden, w: Math.round(p.width), bodyScroll: body.scrollHeight > body.clientHeight, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; })()`);
  check('手机端暂停→图鉴：面板不超出屏幕、卡片列表可滚动查看', mCodex.open && mCodex.w <= 390 && mCodex.bodyScroll && mCodex.sw <= mCodex.iw, JSON.stringify(mCodex));
  await click('[data-codex-close]');
  await sleep(80);
  await click('[data-resume]');
  await sleep(100);

  await setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await goto('game/toybox-blaster', 800);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3000);
  await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(300);
  const lPlay = await readMobileLayout();
  check('手机 844×390 横屏：经典 4:3 舞台放大到 440+ 宽、单移动摇杆与叠层 HUD 全在舞台内、三按钮均 ≥44px、一屏无横向溢出',
    lPlay.stage[0] >= 440 && lPlay.stage[1] >= 245 && lPlay.ratio >= 1.25 && lPlay.ratio <= 1.42
      && lPlay.view === 'classic' && lPlay.visible[0] === 256 && lPlay.visible[1] === 192
      && lPlay.backing[0] === 512 && lPlay.backing[1] === 384
      && lPlay.world[0] === 368 && lPlay.world[1] === 207
      && lPlay.sticks === 1 && lPlay.aimSticks === 0 && lPlay.stickInStage && lPlay.oldHidden && lPlay.hudInside
      && lPlay.buttons.every((b) => b && b.visible && b.inStage && b.w >= 44 && b.h >= 44)
      && lPlay.overflow.every((v) => v <= 0)
      && lPlay.sw <= lPlay.iw && lPlay.rootH <= lPlay.vh
      && lPlay.htmlOverflow === 'hidden' && lPlay.bodyOverflow === 'hidden'
      && lPlay.rootTouch === 'none' && lPlay.rootOverscroll === 'none' && lPlay.canvasTouch === 'none'
      && lPlay.touch === true && lPlay.inputMode === 'touch',
    JSON.stringify(lPlay));
  const lSafe = await js(`(() => {
    const stick = document.querySelector('.mod-toybox-mstick').getBoundingClientRect();
    const actions = [...document.querySelectorAll('.mod-toybox-mactions .mod-toybox-mbtn')].map((b) => b.getBoundingClientRect());
    const stage = document.querySelector('.mod-toybox-stage').getBoundingClientRect();
    const root = document.querySelector('.mod-toybox-root');
    const rs = getComputedStyle(root);
    return {
      stickLeftInset: Math.round(stick.left - stage.left),
      stickBottomInset: Math.round(stage.bottom - stick.bottom),
      actionRightInset: Math.round(stage.right - Math.max(...actions.map((r) => r.right))),
      actionTopInset: Math.round(Math.min(...actions.map((r) => r.top)) - stage.top),
      rootTouch: rs.touchAction,
      rootOverscroll: rs.overscrollBehaviorY,
      rootOverflow: rs.overflow
    };
  })()`);
  check('横屏单摇杆与三枚 HUD 按钮都在舞台安全区内缩 ≥6px、不贴系统手势区，根节点禁用触控手势与滚动链',
    lSafe.stickLeftInset >= 6 && lSafe.stickBottomInset >= 6 && lSafe.actionRightInset >= 6 && lSafe.actionTopInset >= 6
      && lSafe.rootTouch === 'none' && lSafe.rootOverscroll === 'none' && lSafe.rootOverflow === 'hidden',
    JSON.stringify(lSafe));
  const lFs = await t.send('Runtime.evaluate', {
    expression: `(async () => {
      document.querySelector('.mod-toybox-mbtn[data-fullscreen]')?.click();
      await new Promise((r) => setTimeout(r, 650));
      const root = document.querySelector('.mod-toybox-root');
      const portal = document.querySelector('.mod-toybox-portal');
      return { fullscreen: Boolean(document.fullscreenElement), fsIsRoot: document.fullscreenElement === root, portalInRoot: root.contains(portal) };
    })()`,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  });
  const lFsInfo = (lFs && lFs.result && lFs.result.value) || {};
  await sleep(220);
  check('手机横屏放大真实全屏：全屏元素是 root 且弹窗层随 root 一起进入全屏子树',
    lFsInfo.fullscreen === true && lFsInfo.fsIsRoot === true && lFsInfo.portalInRoot === true,
    JSON.stringify(lFsInfo));
  await hook(`maxCharge()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'card'`, 2500);
  await sleep(360);
  const lCardPick = await js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const portal = document.querySelector('.mod-toybox-portal');
    const modal = document.querySelector('[data-card-modal]');
    const panel = modal.querySelector('.mod-toybox-panel-card').getBoundingClientRect();
    const cards = [...document.querySelectorAll('[data-card-list] .mod-toybox-card')];
    const tops = cards.map((c) => Math.round(c.getBoundingClientRect().top));
    const rows = new Set(tops).size;
    const hits = cards.map((c) => { const r = c.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Boolean(h && h.closest('[data-card-list] .mod-toybox-card')); });
    const reroll = document.querySelector('[data-card-reroll]').getBoundingClientRect();
    return { open: !modal.hidden, inRoot: root.contains(portal) && root.contains(modal), cards: cards.length, rows, panel: [Math.round(panel.left), Math.round(panel.top), Math.round(panel.width), Math.round(panel.height)], vh: window.innerHeight, vw: window.innerWidth, cardW: Math.round(cards[0].getBoundingClientRect().width), hits, rerollBottom: Math.round(reroll.bottom), sw: document.documentElement.scrollWidth, iw: window.innerWidth };
  })()`);
  check('手机 844×390 横屏抽卡弹层：挂载在 root 内、三张卡同一行且整卡可点、重抽按钮在屏内、面板不超出屏幕',
    lCardPick.open && lCardPick.inRoot && lCardPick.cards === 3 && lCardPick.rows === 1 && lCardPick.cardW >= 170
      && lCardPick.panel[1] >= 0 && lCardPick.panel[1] + lCardPick.panel[3] <= lCardPick.vh + 1 && lCardPick.panel[2] <= lCardPick.vw
      && lCardPick.hits.every(Boolean) && lCardPick.rerollBottom <= lCardPick.vh + 1 && lCardPick.sw <= lCardPick.iw,
    JSON.stringify(lCardPick));
  await js(`document.querySelector('[data-card-list] .mod-toybox-card').click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 2500);
  await click('[data-pause-btn]');
  await sleep(120);
  const lPauseHit = await js(`(() => {
    const panel = document.querySelector('.mod-toybox-panel-pause');
    const r = panel.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
    return { open: !document.querySelector('[data-pause-modal]').hidden, inPanel: Boolean(hit && hit.closest('.mod-toybox-panel-pause')), panel: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], vh: window.innerHeight };
  })()`);
  check('手机 844×390 横屏暂停弹层：同样挂在 root 内、位于舞台层之上可点击、不超出屏幕',
    lPauseHit.open && lPauseHit.inPanel && lPauseHit.panel[1] >= 0 && lPauseHit.panel[1] + lPauseHit.panel[3] <= lPauseHit.vh + 1,
    JSON.stringify(lPauseHit));
  await click('[data-resume]');
  await sleep(80);
  await t.send('Runtime.evaluate', {
    expression: `(async () => { if (document.fullscreenElement) { await document.exitFullscreen(); await new Promise((r) => setTimeout(r, 260)); } return !document.fullscreenElement; })()`,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  });
  await sleep(120);

  /* ---------- 横屏放大兼容模式：不请求系统全屏，用 CSS 旋转铺满避开全屏手势 ---------- */
  await setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await goto('game/toybox-blaster', 800);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3000);
  await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(200);
  await click('[data-pause-btn]');
  await sleep(100);
  const fbToggle = await js(`(() => {
    const b = document.querySelector('[data-setting-fs-fallback]');
    const before = { text: b.textContent, pressed: b.getAttribute('aria-pressed') };
    b.click();
    const after = { text: b.textContent, pressed: b.getAttribute('aria-pressed') };
    return { before, after };
  })()`);
  await sleep(120);
  await click('[data-resume]');
  await sleep(120);
  const fb = await t.send('Runtime.evaluate', {
    expression: `(async () => {
      document.querySelector('[data-fullscreen]')?.click();
      await new Promise((r) => setTimeout(r, 320));
      const root = document.querySelector('.mod-toybox-root');
      const stage = document.querySelector('.mod-toybox-stage').getBoundingClientRect();
      const btn = document.querySelector('.mod-toybox-mbtn[data-fullscreen]');
      return {
        fullscreen: Boolean(document.fullscreenElement),
        cssLandscape: root.dataset.cssLandscape,
        cssRotate: root.dataset.cssRotate,
        orientation: root.dataset.orientation,
        rootRect: [Math.round(root.getBoundingClientRect().width), Math.round(root.getBoundingClientRect().height)],
        rootClient: [root.clientWidth, root.clientHeight],
        stageVisual: [Math.round(stage.width), Math.round(stage.height)],
        btnText: btn.textContent,
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth
      };
    })()`,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  });
  const fbInfo = (fb && fb.result && fb.result.value) || {};
  check('横屏放大兼容模式：设置开关可开启，点击后不进入系统全屏，改为 CSS 旋转铺满并保持横屏舞台比例',
    fbToggle.before.text === '放大兼容模式：关' && fbToggle.before.pressed === 'false'
      && fbToggle.after.text === '放大兼容模式：开' && fbToggle.after.pressed === 'true'
      && fbInfo.fullscreen === false && fbInfo.cssLandscape === '1' && fbInfo.cssRotate === '1'
      && fbInfo.orientation === 'landscape' && fbInfo.rootClient[0] >= 844 && fbInfo.rootClient[1] >= 390
      && fbInfo.rootRect[0] <= 390 && fbInfo.rootRect[1] <= 844
      && fbInfo.stageVisual[0] >= 245 && fbInfo.stageVisual[1] >= 440
      && fbInfo.btnText === '退出' && fbInfo.sw <= fbInfo.iw,
    JSON.stringify({ fbToggle, fbInfo }));
  await js(`(() => {
    const b = document.querySelector('[data-setting-fs-fallback]');
    if (b && b.getAttribute('aria-pressed') === 'true') b.click();
  })()`);
  await sleep(120);

  for (const vp of [{ w: 375, h: 667 }, { w: 320, h: 568 }]) {
    await setViewport(vp.w, vp.h, { mobile: true, touch: true, dpr: 2 });
    await goto('game/toybox-blaster', 800);
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
    await click('[data-start]');
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3000);
    await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
    await sleep(220);
    const lay = await readMobileLayout();
    check(`手机 ${vp.w}×${vp.h} 竖屏：近方形舞台满宽、单摇杆、HUD 全在舞台内且不换行溢出、无横向滚动/滚动穿透`,
      lay.stage[0] >= vp.w - 16 && lay.stage[1] >= 300 && Math.abs(lay.stage[0] - lay.stage[1]) <= 8
        && lay.ratio >= 0.92 && lay.ratio <= 1.08 && lay.view === 'square'
        && lay.visible[0] === 204 && lay.visible[1] === 204 && lay.backing[0] === 408 && lay.backing[1] === 408
        && lay.world[0] === 368 && lay.world[1] === 207
        && lay.sticks === 1 && lay.aimSticks === 0 && lay.stickInStage && lay.oldHidden && lay.hudInside
        && Object.values(lay.bars).every(Boolean)
        && lay.buttons.every((b) => b && b.visible && b.inStage && b.w >= 44 && b.h >= 44)
        && lay.overflow.every((v) => v <= 0)
        && lay.sw <= lay.iw && lay.rootH <= lay.vh
        && lay.htmlOverflow === 'hidden' && lay.bodyOverflow === 'hidden'
        && lay.rootTouch === 'none' && lay.rootOverscroll === 'none' && lay.canvasTouch === 'none'
        && lay.touch && lay.inputMode === 'touch',
      JSON.stringify(lay));
  }

  /* ===================== 7. 减弱动效 / 切游戏清理 ===================== */
  await setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await setReducedMotion(true);
  await goto('game/toybox-blaster', 800);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
  await click('[data-start]');
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3000);
  await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(150);
  const red = await snap();
  check('减弱动效：匹配 reducedMotion 并正常开局', red.reducedMotion === true && red.phase === 'playing', JSON.stringify({ reduced: red.reducedMotion, phase: red.phase }));
  await setReducedMotion(false);

  await js(`document.querySelector('a[data-game-switch="cat-command"]').click()`);
  await sleep(300);
  const sd = await js(`({ open: Boolean(document.querySelector('#game-switch-confirm')?.open), paused: document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.() || null })`);
  check('对局中切游戏：确认框弹出并自动暂停', sd.open && sd.paused?.paused === true && sd.paused?.hasRaf === false, JSON.stringify({ open: sd.open, phase: sd.paused?.phase }));
  await js(`document.querySelector('[data-game-confirm-cancel]').click()`);
  await sleep(200);
  const ac = await snap();
  check('取消切游戏后恢复运行', ac && ac.phase === 'playing' && ac.hasRaf === true, JSON.stringify({ phase: ac?.phase }));
  await js(`document.querySelector('a[data-game-switch="cat-command"]').click()`);
  await sleep(300);
  await js(`document.querySelector('[data-game-confirm-accept]').click()`);
  await waitFor(`location.hash.includes('cat-command') && Boolean(document.querySelector('.mod-catcmd-root'))`, 5000);
  await sleep(200);
  const left = await js(`({ root: Boolean(document.querySelector('.mod-toybox-root')), portal: Boolean(document.querySelector('.mod-toybox-portal')), hook: Boolean(document.querySelector('.mod-toybox-root')?.__toybox), cat: Boolean(document.querySelector('.mod-catcmd-root')) })`);
  check('确认退出：根节点 / portal / 钩子全部清理', left.root === false && left.portal === false && left.hook === false && left.cat === true, JSON.stringify(left));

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


