/**
 * 糖豆玩具枪（TOYBOX_BLASTER.EXE）v9 界面与定位重构回归：
 * - v9：开始界面改为舞台内紧凑糖果像素待机卡片（顶部站点导航 + GAME_08 切换栏始终可见可点、不再整屏蒙层）；
 *   点击开始闯关后舞台容器 480ms 平滑纵向展开（禁止 scaleY/拉伸像素），展开后自动平滑滚动使导航+切换栏贴顶、舞台填满剩余视口；
 *   画布 backing 与 CSS 像素 1:1（逻辑 2× 整数像素），高屏按可视高度动态扩展纵向世界与背景，不拉伸、不露黑边；
 *   暂停界面改为奶油白糖果像素风、固定标题/底部按钮、「本局构筑 / 设置」两 Tab 内部滚动，重新开始/返回准备为两段确认小入口；
 *   保留 v8 动态摇杆、头顶血条、BOSS 专属多管血条 + 归属标记 + 击破收场、升级 LEVEL UP 节奏、移动停火/自动锁敌、桌面键鼠与切游戏清理。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite } from './helpers/browser.mjs';
import {
  WORLD_W, WORLD_H, MOBILE_WORLD_H, MOBILE_ARENA, PLAYER_BASE, WEAPONS, WEAPON_LIST, ENEMY_TYPES, ENEMY_UNLOCK_WAVE,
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
  const waitCardReady = async () => {
    await waitFor(`!document.querySelector('[data-card-modal]').hidden && !document.querySelector('.mod-toybox-root').__toybox.snapshot().cardLocked`, 3000);
    await sleep(70);
  };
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
    await js(`(() => {
      const h = document.querySelector('.mod-toybox-root').__toybox;
      const c = document.querySelector('[data-canvas]');
      const r = c.getBoundingClientRect();
      const clientX = r.left + (${lx} / ${WORLD_W}) * r.width;
      const clientY = r.top + (${ly} / ${WORLD_H}) * r.height;
      const base = { bubbles: true, cancelable: true, clientX, clientY, pointerId: 31, pointerType: 'mouse', button: 0 };
      c.dispatchEvent(new PointerEvent('pointermove', base));
      c.dispatchEvent(new PointerEvent('pointerdown', base));
      const s0 = h.snapshot().stats.shots;
      for (let i = 0; i < 24; i += 1) {
        h.test.advance(0.02);
        if (h.snapshot().stats.shots > s0) break;
      }
      window.dispatchEvent(new PointerEvent('pointerup', base));
      h.test.advance(0.02);
      return true;
    })()`);
  };
  // 无头环境 rAF 可能只有几 fps；射击类断言在页面内同步完成移动/按下/推进/松开，避免 CDP 间隔里 rAF 多开一枪
  const fireOnce = async (lx, ly, flight = 0.35) => js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    const c = document.querySelector('[data-canvas]');
    const r = c.getBoundingClientRect();
    const clientX = r.left + (${lx} / ${WORLD_W}) * r.width;
    const clientY = r.top + (${ly} / ${WORLD_H}) * r.height;
    const base = { bubbles: true, cancelable: true, clientX, clientY, pointerId: 31, pointerType: 'mouse', button: 0 };
    c.dispatchEvent(new PointerEvent('pointermove', base));
    c.dispatchEvent(new PointerEvent('pointerdown', base));
    const shots0 = h.snapshot().stats.shots;
    for (let i = 0; i < 24; i += 1) {
      h.test.advance(0.02);
      if (h.snapshot().stats.shots > shots0) break;
    }
    window.dispatchEvent(new PointerEvent('pointerup', base));
    h.test.advance(${flight});
    return true;
  })()`);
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
  check('GAMES 收录第 8 款游戏 toybox-blaster，游戏总数与最大序号一致（工具 7）',
    GAMES.length === Math.max(...GAMES.map((g) => g.order)) && TOOLS.length === 7 && Boolean(game) && game.order === 8,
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

  check('Bug 修复源码：drawPickups 过滤 active、portal 继续 updateBullets、静态怪不击退、强制击退也走障碍修正',
    /function drawPickups\(\w*\)[\s\S]{0,220}if \(!p\.active\) continue;/.test(renderSource)
      && /phase === 'portal'：[\s\S]{0,480}updateBullets\(dt\)/.test(mainSource)
      && /const canKnock = opts\.forceKnock[\s\S]{0,140}!def\.static && !def\.obstacleBound/.test(mainSource)
      && /强制击退也照样做障碍修正[\s\S]{0,120}resolveObstacleCollision\(e, e\.radius, g\.arena\.obstacles, activeBounds\)/.test(mainSource)
      && /分离推挤不允许把怪推进障碍物[\s\S]{0,180}for \(const e of alive\) resolveObstacleCollision/.test(mainSource));

  check('碰撞修正 v10：多轮交替处理边界+障碍，被塞进障碍/夹在边界或窄缝中的实体最终完全脱离障碍',
    (() => {
      const bounds = { left: 10, top: 10, right: 358, bottom: 197 };
      const obs = [{ x: 10, y: 50, w: 20, h: 20 }, { x: 36, y: 50, w: 14, h: 20 }];
      const inside = { x: 15, y: 60 };
      resolveObstacleCollision(inside, 8, obs, bounds);
      const okInside = !queryObstacleHit(inside.x, inside.y, 7.99, obs)
        && inside.x >= bounds.left + 8 - 0.01 && inside.x <= bounds.right - 8 + 0.01
        && inside.y >= bounds.top + 8 - 0.01 && inside.y <= bounds.bottom - 8 + 0.01;
      const gap = { x: 33, y: 60 };
      resolveObstacleCollision(gap, 8, obs, bounds);
      const okGap = !queryObstacleHit(gap.x, gap.y, 7.99, obs)
        && gap.x >= bounds.left + 8 - 0.01 && gap.x <= bounds.right - 8 + 0.01;
      const cornerObs = [{ x: 10, y: 170, w: 24, h: 18 }];
      const corner = { x: 12, y: 190 };
      resolveObstacleCollision(corner, 8, cornerObs, bounds);
      const okCorner = !queryObstacleHit(corner.x, corner.y, 7.99, cornerObs)
        && corner.y <= bounds.bottom - 8 + 0.01;
      return okInside && okGap && okCorner;
    })());

  check('v10 手机端顶部空气墙移除：MOBILE_ARENA.top=4 贴画布顶沿并留出主角贴图 9px 头部，最小中心 y=9（贴图顶=0）可走到最上面，不再停在旧 top:60 或 24',
    (() => {
      const p = { x: 184, y: 0 };
      resolveObstacleCollision(p, PLAYER_BASE.radius, [], MOBILE_ARENA);
      return MOBILE_ARENA.top === 4 && MOBILE_ARENA.bottom === 310
        && Math.abs(p.y - (MOBILE_ARENA.top + PLAYER_BASE.radius)) < 0.01
        && p.y === 9 && p.y - 9 === 0 && p.y < 24;
    })());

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
  const mid24 = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    const c = document.querySelector('[data-canvas]'); const r = c.getBoundingClientRect();
    const base = { bubbles: true, cancelable: true, clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.2, pointerId: 41, pointerType: 'mouse', button: 0 };
    c.dispatchEvent(new PointerEvent('pointermove', base));
    c.dispatchEvent(new PointerEvent('pointerdown', base));
    h.test.advance(0.04);
    window.dispatchEvent(new PointerEvent('pointerup', base));
    return h.snapshot();
  })()`);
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
  check('v4/v10 大肥鲸全屏海浪：固定炮台照常受伤但不再被强制位移（避免被推进障碍物后打不到）',
    Boolean(wStaticBefore && wStaticAfter) && Math.abs(wStaticAfter.y - wStaticBefore.y) < 0.8
      && Math.abs(wStaticAfter.x - wStaticBefore.x) < 0.8 && wStaticAfter.hp < wStaticBefore.hp,
    JSON.stringify({ before: wStaticBefore && { x: wStaticBefore.x, y: wStaticBefore.y, hp: wStaticBefore.hp }, after: wStaticAfter && { x: wStaticAfter.x, y: wStaticAfter.y, hp: wStaticAfter.hp, maxHp: wStaticAfter.maxHp } }));

  // v10 怪物卡进障碍物回归：强制击退、同伴分离、分裂/召唤落点都不能把怪留在障碍物内
  const knockCases = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    h.test.startWith('peashooter');
    h.test.killAll();
    const base = h.snapshot();
    const obs = base.arena.obstacles;
    const bounds = base.stageSize.bounds;
    const overlapFor = (x, y, r) => obs.some((o) => {
      const nx = Math.max(o.x, Math.min(x, o.x + o.w));
      const ny = Math.max(o.y, Math.min(y, o.y + o.h));
      return Math.hypot(x - nx, y - ny) < r - 0.05;
    });
    const results = [];
    for (const type of ['spring', 'boss']) {
      h.test.killAll();
      const defRadius = type === 'boss' ? 18 : 7;
      const ob = obs.find((o) => {
        const cy = o.y + o.h / 2;
        const yOk = cy >= bounds.top + defRadius + 2 && cy <= bounds.bottom - defRadius - 2;
        const leftOk = o.x - defRadius - 4 >= bounds.left + defRadius + 0.5;
        const rightOk = o.x + o.w + defRadius + 4 <= bounds.right - defRadius - 0.5;
        return yOk && (leftOk || rightOk);
      });
      if (!ob) { results.push({ type, error: 'no-obstacle' }); continue; }
      const cy = ob.y + ob.h / 2;
      const leftOk = ob.x - defRadius - 4 >= bounds.left + defRadius + 0.5;
      const side = leftOk ? -1 : 1;
      const sx = side < 0 ? ob.x - defRadius - 4 : ob.x + ob.w + defRadius + 4;
      h.test.spawnEnemy(type, sx, cy, { hpMult: 100 });
      const list = h.snapshot().enemies;
      const idx = list.length - 1;
      const e = list[idx];
      const km = type === 'boss' ? 0.35 : 1;
      const knockX = (side < 0 ? 1 : -1) * ((defRadius + 9) / km);
      h.test.hurtEnemyAt(idx, 1, { knockX, knockY: 0, forceKnock: true });
      const after = h.snapshot().enemies.find((x) => x.id === e.id);
      results.push({
        type, start: [e.x, e.y], after: after && [Number(after.x.toFixed(2)), Number(after.y.toFixed(2))],
        radius: e.radius, overlap: after ? overlapFor(after.x, after.y, e.radius) : true,
        moved: after ? Math.hypot(after.x - e.x, after.y - e.y) : 0, dmg: after ? e.hp - after.hp : 0
      });
    }
    h.test.killAll();
    // 空旷处 Boss 仍能被强制击退（修正不是把强制击退直接禁用）
    let open = null;
    for (let yy = bounds.top + 26; yy <= bounds.bottom - 26 && !open; yy += 10) {
      for (let xx = bounds.left + 26; xx <= bounds.right - 50; xx += 10) {
        const clearAt = (px) => !obs.some((o) => Math.hypot(px - Math.max(o.x, Math.min(px, o.x + o.w)), yy - Math.max(o.y, Math.min(yy, o.y + o.h))) < 26);
        if (clearAt(xx) && clearAt(xx + 40)) { open = { x: xx, y: yy }; break; }
      }
    }
    let bossOpen = null;
    if (open) {
      h.test.spawnEnemy('boss', open.x, open.y, { hpMult: 100, affixes: [] });
      const ol = h.snapshot().enemies;
      const oi = ol.length - 1;
      const ob = ol[oi];
      h.test.hurtEnemyAt(oi, 1, { knockX: 100, knockY: 0, forceKnock: true });
      const oa = h.snapshot().enemies.find((x) => x.id === ob.id);
      bossOpen = oa ? {
        start: [ob.x, ob.y], after: [oa.x, oa.y], moved: Math.hypot(oa.x - ob.x, oa.y - ob.y),
        overlap: overlapFor(oa.x, oa.y, oa.radius), dmg: ob.hp - oa.hp
      } : null;
    }
    return { results, bossOpen };
  })()`);
  check('v10 强制击退（含 Boss / 鲸鱼海浪漫推）不会把怪塞进障碍物，伤害照常结算，空旷处 Boss 仍会被强制击退',
    knockCases.results && knockCases.results.length === 2
      && knockCases.results.every((c) => !c.error && c.overlap === false && c.dmg >= 1)
      && knockCases.results.some((c) => c.type === 'spring' && c.moved > 1)
      && knockCases.bossOpen && knockCases.bossOpen.overlap === false && knockCases.bossOpen.dmg >= 1 && knockCases.bossOpen.moved > 10,
    JSON.stringify(knockCases));

  const separationCase = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    h.test.startWith('peashooter');
    h.test.killAll();
    const base = h.snapshot();
    const obs = base.arena.obstacles;
    const bounds = base.stageSize.bounds;
    const ob = obs.find((o) => o.x - 9 >= bounds.left + 8 && o.y + o.h / 2 >= bounds.top + 9 && o.y + o.h / 2 <= bounds.bottom - 9);
    if (!ob) return { error: 'no-obstacle' };
    const cy = ob.y + ob.h / 2;
    h.test.spawnEnemy('spring', ob.x - 9, cy, { hpMult: 100 });
    h.test.spawnEnemy('spring', ob.x - 8, cy, { hpMult: 100 });
    const list = h.snapshot().enemies;
    for (let i = 0; i < list.length; i += 1) {
      h.test.setEnemyField(i, 'freezeTimer', 2);
      h.test.setEnemyField(i, 'speedMult', 0);
    }
    h.test.advance(0.12);
    const after = h.snapshot().enemies;
    const overlapFor = (x, y, r) => obs.some((o) => {
      const nx = Math.max(o.x, Math.min(x, o.x + o.w));
      const ny = Math.max(o.y, Math.min(y, o.y + o.h));
      return Math.hypot(x - nx, y - ny) < r - 0.05;
    });
    return {
      count: after.length,
      overlapping: after.filter((e) => overlapFor(e.x, e.y, e.radius)).map((e) => ({ type: e.type, x: e.x, y: e.y, r: e.radius })),
      positions: after.map((e) => [Number(e.x.toFixed(2)), Number(e.y.toFixed(2))])
    };
  })()`);
  check('v10 冻结怪被同伴分离推挤到障碍物边时，收尾碰撞会把它拉出障碍物，不再定格在障碍里',
    !separationCase.error && separationCase.count === 2 && separationCase.overlapping.length === 0,
    JSON.stringify(separationCase));

  const spawnCases = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    h.test.startWith('peashooter');
    h.test.killAll();
    const base = h.snapshot();
    const obs = base.arena.obstacles;
    const bounds = base.stageSize.bounds;
    const overlapFor = (x, y, r) => obs.some((o) => {
      const nx = Math.max(o.x, Math.min(x, o.x + o.w));
      const ny = Math.max(o.y, Math.min(y, o.y + o.h));
      return Math.hypot(x - nx, y - ny) < r - 0.05;
    });
    const results = {};
    const ob0 = obs.find((o) => o.w >= 18 && o.h >= 16 && o.x + o.w / 2 > bounds.left + 14 && o.x + o.w / 2 < bounds.right - 14) || obs[0];
    h.test.spawnEnemy('spring', ob0.x + ob0.w / 2, ob0.y + ob0.h / 2, { hpMult: 100 });
    const spList = h.snapshot().enemies;
    const sp = spList[spList.length - 1];
    results.inside = { overlap: overlapFor(sp.x, sp.y, sp.radius), pos: [Number(sp.x.toFixed(1)), Number(sp.y.toFixed(1))], center: [ob0.x + ob0.w / 2, ob0.y + ob0.h / 2] };
    h.test.killAll();
    const gOb = obs.find((o) => {
      const cy = o.y + o.h / 2;
      return o.x - 12 >= bounds.left + 11.5 && cy >= bounds.top + 12 && cy <= bounds.bottom - 12;
    });
    if (!gOb) { results.summon = { error: 'no-obstacle' }; return results; }
    const gcY = gOb.y + gOb.h / 2;
    h.test.spawnEnemy('gacha', gOb.x - 12, gcY, { hpMult: 100 });
    h.test.setEnemyState(0, 'summon');
    h.test.setEnemyField(0, 'timer', 0.001);
    h.test.advance(0.14);
    const after = h.snapshot().enemies;
    const gacha = after.find((e) => e.type === 'gacha');
    const minions = after.filter((e) => e.summonedBy && gacha && e.summonedBy === gacha.id);
    results.summon = {
      gacha: gacha ? { overlap: overlapFor(gacha.x, gacha.y, gacha.radius), pos: [Number(gacha.x.toFixed(1)), Number(gacha.y.toFixed(1))] } : null,
      minions: minions.map((e) => ({ type: e.type, x: Number(e.x.toFixed(1)), y: Number(e.y.toFixed(1)), r: e.radius, overlap: overlapFor(e.x, e.y, e.radius), inBounds: e.x >= bounds.left + e.radius - 0.05 && e.x <= bounds.right - e.radius + 0.05 && e.y >= bounds.top + e.radius - 0.05 && e.y <= bounds.bottom - e.radius + 0.05 }))
    };
    return results;
  })()`);
  check('v10 分裂 / 召唤怪落点合法性：贴障碍生成的扭蛋机召唤小怪全部落在无障碍合法位置，直接塞进障碍的显式生成也会被弹出',
    spawnCases.inside && spawnCases.inside.overlap === false
      && spawnCases.summon && !spawnCases.summon.error && spawnCases.summon.gacha && spawnCases.summon.gacha.overlap === false
      && spawnCases.summon.minions.length === 2
      && spawnCases.summon.minions.every((m) => m.overlap === false && m.inBounds === true),
    JSON.stringify(spawnCases));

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
    await hook('advance(0.4)');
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
  await hook('advance(0.18)');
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
  await fireOnce(250, sY, 0.3);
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
  await waitCardReady();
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
  await waitCardReady();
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
    await waitCardReady();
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
    const btns = [...p.querySelectorAll('.mod-toybox-panel-actions .mod-toybox-btn')].map((b) => ({ text: b.textContent.trim(), parent: b.parentElement.className, top: Math.round(b.getBoundingClientRect().top), h: Math.round(b.getBoundingClientRect().height) }));
    const minor = [...p.querySelectorAll('.mod-toybox-pause-minor .mod-toybox-pause-link')].map((b) => b.textContent.trim());
    const tabs = [...p.querySelectorAll('[data-pause-tab]')].map((b) => b.textContent.trim());
    const buildPane = p.querySelector('[data-pause-pane="build"]');
    return { text: p.textContent, btns, minor, tabs, buildVisible: Boolean(buildPane && !buildPane.hidden), settingsHidden: Boolean(p.querySelector('[data-pause-pane="settings"]')?.hidden), chips: p.querySelectorAll('.mod-toybox-bond-chip').length };
  })()`);
  check('暂停面板（v9 糖果风）：本局构筑/设置两 Tab，构筑显示已选补给卡、天使/恶魔卡与羁绊；底部继续闯关/查看图鉴固定，重新开始/返回准备收为小入口',
    (await snap()).phase === 'paused' && pauseInfo.text.includes('跳跳糖鞋') && pauseInfo.text.includes('幽灵糖') && pauseInfo.text.includes('大号糖豆')
      && pauseInfo.text.includes('血肉契约') && pauseInfo.text.includes('灵异茶会') && pauseInfo.chips >= 1
      && pauseInfo.tabs.join('|') === '本局构筑|设置' && pauseInfo.buildVisible === true && pauseInfo.settingsHidden === true
      && pauseInfo.btns.length === 2 && pauseInfo.btns[0].text === '继续闯关' && pauseInfo.btns[1].text === '查看图鉴'
      && pauseInfo.btns.every((b) => b.parent === 'mod-toybox-panel-actions' && b.h >= 44)
      && pauseInfo.minor.includes('重新开始') && pauseInfo.minor.includes('返回准备'),
    JSON.stringify({ btns: pauseInfo.btns, minor: pauseInfo.minor, tabs: pauseInfo.tabs, buildVisible: pauseInfo.buildVisible }));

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
    if (st.phase === 'card') { await waitCardReady(); await js(`document.querySelector('[data-card-id]')?.click()`); await sleep(100); st = await snap(); }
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
  const burst = await js(`(() => {
    const h = document.querySelector('.mod-toybox-root').__toybox;
    const c = document.querySelector('[data-canvas]'); const r = c.getBoundingClientRect();
    const clientX = r.left + (330 / ${WORLD_W}) * r.width; const clientY = r.top + (${burstY} / ${WORLD_H}) * r.height;
    const base = { bubbles: true, cancelable: true, clientX, clientY, pointerId: 31, pointerType: 'mouse', button: 0 };
    c.dispatchEvent(new PointerEvent('pointermove', base));
    c.dispatchEvent(new PointerEvent('pointerdown', base));
    h.test.advance(0.02);
    const early = h.snapshot();
    window.dispatchEvent(new PointerEvent('pointerup', base));
    h.test.advance(0.24);
    const late = h.snapshot();
    return { early, late };
  })()`);
  const burstEarly = burst.early;
  const burstLate = burst.late;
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
    await hook('freezeWaveSpawns()');
    await hook('killAll()');
    await hook('clearObstacles()');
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
  await fireOnce(184, 40, 0.42);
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
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.24);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().enemies.some((e) => e.type === 'cannon' && e.freezeTimer > 0)`, 1600);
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
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.24);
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
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.16);
  const frozenFirst = (await snap()).enemies.find((e) => e.type === 'cannon');
  await hook(`setEnemyField(0, 'freezeTimer', 0)`);
  await hook('advance(0.06)');
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.16);
  const frozenLocked = (await snap()).enemies.find((e) => e.type === 'cannon');
  await hook(`setEnemyField(0, 'freezeLock', 0)`);
  await hook('advance(0.12)');
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.16);
  const frozenAgain = (await snap()).enemies.find((e) => e.type === 'cannon');
  check('v6 防无限冻结：冻结结束后的免冻期拒绝再次叠冰，免冻期结束后才能重新冻结',
    frozenFirst && frozenFirst.freezeTimer > 0 && frozenFirst.freezeLock > 1.5
      && frozenLocked && frozenLocked.freezeTimer === 0 && frozenLocked.iceStacks === 0 && frozenLocked.freezeLock > 0
      && frozenAgain && frozenAgain.freezeTimer > 0,
    JSON.stringify({ first: frozenFirst && { f: frozenFirst.freezeTimer, lock: frozenFirst.freezeLock }, locked: frozenLocked && { f: frozenLocked.freezeTimer, s: frozenLocked.iceStacks, lock: frozenLocked.freezeLock }, again: frozenAgain && frozenAgain.freezeTimer }));

  /* ---- 无限火爆炸防护 + 引火糖纸 2 次点燃 ---- */
  await resetDuel('peashooter', ['blaze-candy', 'kindling-wrapper']);
  await hook(`spawnEnemy('cannon', 184, 124, { hpMult: 60 })`);
  await sleep(40);
  await fireOnce(184, 40, 0.24);
  await fireOnce(184, 40, 0.12);
  const kindlingMid = await snap();
  const kindlingEnemy = kindlingMid.enemies.find((e) => e.type === 'cannon');
  await hook('advance(0.8)');
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.12);
  const fireLockedSnap = await snap();
  const fireLockedEnemy = fireLockedSnap.enemies.find((e) => e.type === 'cannon');
  await hook(`setEnemyField(0, 'fireLock', 0)`);
  await hook('advance(0.16)');
  await fireOnce(184, 40, 0.24);
  await fireOnce(184, 40, 0.24);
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
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.24);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().reactions.some((r) => r.type === 'burn')`, 1800);
  await sleep(50);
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
  for (let i = 0; i < 3; i += 1) await fireOnce(184, 40, 0.24);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().reactions.some((r) => r.type === 'melt')`, 1800);
  await sleep(50);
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
  await hook('advance(0.15)');
  const brittleBefore = (await snap()).enemies.filter((e) => e.type === 'cannon').sort((a, b) => a.x - b.x);
  await fireOnce(184, 40, 0.25);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().reactions.some((r) => r.type === 'brittle')`, 1600);
  await sleep(40);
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

  /* ===================== 6. 手机竖屏 / 横屏（v8 真实纵向加长世界 + 极简 HUD + 动态摇杆 + 头顶血条 + BOSS 专属条） ===================== */
  const coreSrc = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster-core.js'), 'utf8');
  const runtimeSrc = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster.js'), 'utf8');
  const renderSrc = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster-render.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'modules/games/toybox-blaster.css'), 'utf8');
  const tallTpl = buildArena('crayon-yard', true);
  const flatTpl = buildArena('crayon-yard', false);
  check('v8/v10 静态契约：手机端真实纵向扩展世界（MOBILE_WORLD_H=320/MOBILE_ARENA top4-bottom310、顶部边界贴画布顶沿无空气墙），共享模板追加 tall 地形，非 CSS 拉伸；移除放大/旧右下枪械面板；头顶血条/BOSS 标记/专属 HUD 存在',
    MOBILE_WORLD_H === 320 && MOBILE_ARENA.top === 4 && MOBILE_ARENA.bottom === 310
      && WORLD_W === 368 && WORLD_H === 207
      && tallTpl.obstacles.length > flatTpl.obstacles.length && tallTpl.obstacles.some((o) => o.y + o.h > WORLD_H)
      && flatTpl.obstacles.every((o) => o.y + o.h <= WORLD_H)
      && /const W = 27/.test(renderSrc) && /drawPlayerHpBar/.test(renderSrc) && /drawBossMarker/.test(renderSrc) && !/drawLevelUpFx/.test(renderSrc)
      && /backgroundTall/.test(renderSrc) && /data-mboss/.test(runtimeSrc) && /mod-toybox-levelup/.test(runtimeSrc)
      && !/data-fullscreen/.test(runtimeSrc) && !/fsFallback/.test(runtimeSrc.replace(/fsFallback:\s*false/g, ''))
      && !/mod-toybox-mstatus/.test(runtimeSrc) && !/data-m-ammo/.test(runtimeSrc) && !/data-reload-btn/.test(runtimeSrc)
      && !/cssRotate|cssLandscape/.test(runtimeSrc) && !/:fullscreen/.test(cssSrc),
    JSON.stringify({ mobileH: MOBILE_WORLD_H, arena: MOBILE_ARENA, tallObs: tallTpl.obstacles.length, flatObs: flatTpl.obstacles.length }));

  await setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await goto('game/toybox-blaster', 800);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
  await sleep(380);
  const readUiV9 = () => js(`(() => {
    const R = (sel) => { const x = document.querySelector(sel); if (!x) return null; const b = x.getBoundingClientRect(); const cs = getComputedStyle(x); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height), display: cs.display, visibility: cs.visibility, opacity: Number(cs.opacity) }; };
    const root = document.querySelector('.mod-toybox-root');
    const snap = root?.__toybox?.snapshot?.();
    const canvas = document.querySelector('[data-canvas]');
    const swEl = document.querySelector('[data-game-switch-bar]');
    const swB = swEl ? swEl.getBoundingClientRect() : null;
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return e ? { inHeader: Boolean(e.closest('.site-header')), inSwitch: Boolean(e.closest('[data-game-switch-bar]')), tag: e.tagName, cls: String(e.className || '') } : null; };
    return {
      vp: [innerWidth, innerHeight], scrollY: Math.round(scrollY), swOverflow: document.documentElement.scrollWidth - innerWidth,
      sw: swB ? { top: Math.round(swB.top), bottom: Math.round(swB.bottom), left: Math.round(swB.left), right: Math.round(swB.right), w: Math.round(swB.width), h: Math.round(swB.height) } : null,
      header: R('.site-header'), stage: R('.mod-toybox-stage'), ready: R('.mod-toybox-ready'), start: R('[data-start]'), codex: R('[data-open-codex]'),
      detailHeader: R('.detail-header'), footer: R('.site-footer'),
      hitHeader: hit(Math.min(40, innerWidth / 2), 24), hitSwitch: hit(swB ? swB.left + swB.width / 2 : 120, swB ? swB.top + swB.height / 2 : 100),
      phase: snap?.phase || '', layout: snap?.layout || null,
      stageSize: snap?.stageSize ? { outer: [snap.stageSize.outerWidth, snap.stageSize.outerHeight], css: [snap.stageSize.cssWidth, snap.stageSize.cssHeight], vis: [snap.stageSize.visibleWidth, snap.stageSize.visibleHeight], backing: [snap.stageSize.internalWidth, snap.stageSize.internalHeight], pixelScale: snap.stageSize.pixelScale, view: snap.stageSize.view, world: [snap.stageSize.worldWidth, snap.stageSize.worldHeight], bounds: snap.stageSize.bounds } : null,
      canvasCss: [canvas.clientWidth, canvas.clientHeight], backing: [canvas.width, canvas.height],
      readyBg: getComputedStyle(document.querySelector('.mod-toybox-ready')).backgroundColor,
      readyState: root?.dataset.expanded || '', locked: root?.dataset.locked || '', expandingAttr: root?.dataset.expanding || ''
    };
  })()`);
  const readMobileLayout = () => js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const stageEl = document.querySelector('.mod-toybox-stage');
    const stage = stageEl.getBoundingClientRect();
    const canvas = document.querySelector('[data-canvas]');
    const snap = root.__toybox.snapshot();
    const inStage = (node) => {
      if (!node) return false;
      const r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= stage.left - 1 && r.right <= stage.right + 1 && r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1;
    };
    const visible = (sel) => {
      const x = document.querySelector(sel);
      if (!x) return false;
      const cs = getComputedStyle(x);
      const r = x.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const rectOf = (sel) => {
      const x = document.querySelector(sel);
      if (!x) return null;
      const r = x.getBoundingClientRect();
      const cs = getComputedStyle(x);
      return { w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), inStage: inStage(x), opacity: Number(cs.opacity) };
    };
    const removed = {
      fullscreen: Boolean(document.querySelector('[data-fullscreen]')),
      fsFallback: Boolean(document.querySelector('[data-setting-fs-fallback]')),
      mstatus: Boolean(document.querySelector('.mod-toybox-mstatus')),
      mhp: Boolean(document.querySelector('[data-m-hp-fill]')) || Boolean(document.querySelector('[data-m-hp-text]')),
      mbottom: Boolean(document.querySelector('.mod-toybox-mbottom')),
      mactions: Boolean(document.querySelector('.mod-toybox-mactions')),
      maim: Boolean(document.querySelector('.mod-toybox-maim')),
      weapon: Boolean(document.querySelector('[data-m-weapon]')),
      ammo: Boolean(document.querySelector('[data-m-ammo]')),
      reload: Boolean(document.querySelector('[data-reload-btn]')) || Boolean(document.querySelector('[data-m-reload]')),
      mSfx: Boolean(document.querySelector('[data-m-sfx]')),
      aimStick: Boolean(document.querySelector('[data-stick="aim"]'))
    };
    const stickEl = document.querySelector('.mod-toybox-mtouch .mod-toybox-mstick');
    const stickCs = stickEl ? getComputedStyle(stickEl) : null;
    const oldHidden = ['.mod-toybox-topbar', '.mod-toybox-statusbar', '.mod-toybox-hints', '.mod-toybox-controls', '.mod-toybox-boss'].every((sel) => !visible(sel));
    const overflow = ['.mod-toybox-mtop', '.mod-toybox-mscorebox', '.mod-toybox-multbar', '.mod-toybox-mboss', '.mod-toybox-stage'].map((sel) => {
      const x = document.querySelector(sel);
      return x ? x.scrollWidth - x.clientWidth : 0;
    });
    const rs = getComputedStyle(root);
    const stageCs = getComputedStyle(stageEl);
    const mhudCs = getComputedStyle(document.querySelector('.mod-toybox-mhud'));
    return {
      stage: [Math.round(stage.width), Math.round(stage.height)], ratio: Number((stage.width / Math.max(1, stage.height)).toFixed(3)),
      view: snap.stageSize.view, visible: [snap.stageSize.visibleWidth, snap.stageSize.visibleHeight], world: [snap.stageSize.worldWidth, snap.stageSize.worldHeight], bounds: snap.stageSize.bounds,
      backing: [canvas.width, canvas.height], canvasCss: [canvas.clientWidth, canvas.clientHeight], pixelScale: snap.stageSize.pixelScale,
      sticks: document.querySelectorAll('.mod-toybox-mstick').length, stickInStage: inStage(document.querySelector('.mod-toybox-mtouch')),
      stickOpacity: stickCs ? Number(stickCs.opacity) : -1, stickVisibleClass: stickEl ? stickEl.classList.contains('is-visible') : false,
      mtouchInStage: inStage(document.querySelector('.mod-toybox-mtouch')),
      pause: rectOf('[data-pause-btn]'), ult: rectOf('[data-ult-btn]'), scorebox: rectOf('.mod-toybox-mscorebox'),
      mtopInStage: inStage(document.querySelector('.mod-toybox-mtop')),
      mtopVisible: visible('.mod-toybox-mtop'), mhudDisplay: mhudCs.display,
      bossHidden: document.querySelector('[data-mboss]').hidden,
      removed, oldHidden, overflow,
      hudTexts: {
        wave: document.querySelector('[data-m-wave]')?.textContent || '', remaining: document.querySelector('[data-m-remaining]')?.textContent || '',
        score: document.querySelector('[data-m-score]')?.textContent || '', ult: document.querySelector('[data-m-ult-label]')?.textContent || '',
        ultFill: document.querySelector('[data-m-ult-fill]')?.style.width || ''
      },
      rootH: Math.round(root.getBoundingClientRect().height), vh: window.innerHeight, sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      bodyOverflow: getComputedStyle(document.body).overflow, htmlOverflow: getComputedStyle(document.documentElement).overflow,
      rootTouch: rs.touchAction, rootOverscroll: rs.overscrollBehaviorY, canvasTouch: getComputedStyle(canvas).touchAction, stageTouch: stageCs.touchAction,
      inputMode: snap.inputMode, touch: snap.touch, area: snap.stageSize.scale
    };
  })()`);
  const r390 = await readUiV9();
  const r390Content = await js(`(() => {
    const q = (s) => document.querySelector(s);
    const txt = (s) => q(s)?.textContent.trim() || '';
    return {
      kicker: txt('.mod-toybox-ready-kicker'), title: txt('.mod-toybox-ready h4'), lead: txt('.mod-toybox-lead, .mod-toybox-ready-lead'),
      ults: [...document.querySelectorAll('[data-ult-pick]')].map((b) => ({ id: b.dataset.ultPick, h: Math.round(b.getBoundingClientRect().height), active: b.classList.contains('is-active'), pressed: b.getAttribute('aria-pressed') })),
      contracts: [...document.querySelectorAll('[data-contract-pick]')].map((b) => ({ id: b.dataset.contractPick, h: Math.round(b.getBoundingClientRect().height), active: b.classList.contains('is-active') })),
      ultDesc: txt('[data-ult-desc]'), contractDesc: txt('[data-contract-desc]'), best: txt('[data-ready-best], .mod-toybox-ready-best'),
      startH: Math.round(q('[data-start]')?.getBoundingClientRect().height || 0), codexH: Math.round(q('[data-open-codex]')?.getBoundingClientRect().height || 0),
      cardH: Math.round(q('.mod-toybox-ready-card')?.getBoundingClientRect().height || 0)
    };
  })()`);
  check('v9 390×844 开始界面：舞台内紧凑糖果像素待机卡片（非全屏蒙层），顶部导航与 GAME_08 切换栏始终可见可点，标题/简介/4 大招/3 契约/开始闯关/图鉴/最佳成绩完整且触控≥44px',
    r390.phase === 'ready' && r390.header.top === 0 && r390.header.bottom <= r390.sw.top + 4 && r390.sw.top < r390.header.bottom + 8
      && r390.stage.top >= r390.sw.bottom - 1 && r390.ready.bottom <= r390.vp[1] && r390.stage.h <= r390.vp[1] * 0.62
      && r390.readyBg === 'rgba(0, 0, 0, 0)' && r390.hitHeader.inHeader && r390.hitSwitch.inSwitch
      && r390.swOverflow <= 0 && r390.detailHeader.top <= r390.header.bottom
      && /TOYBOX_BLASTER\.EXE \/\/ INFINITE/.test(r390Content.kicker) && r390Content.title === '糖豆玩具枪'
      && /无限波次/.test(r390Content.lead) && /充能布丁/.test(r390Content.lead)
      && r390Content.ults.length === 4 && r390Content.ults.every((u) => u.h >= 44) && r390Content.ults[0].active && r390Content.ults[0].pressed === 'true'
      && r390Content.contracts.length === 3 && r390Content.contracts.every((c) => c.h >= 44) && r390Content.contracts[0].active
      && r390Content.ultDesc.length > 4 && r390Content.ultDesc.length <= 40 && r390Content.contractDesc.includes('标准难度')
      && r390Content.startH >= 44 && r390Content.codexH >= 44 && /最佳/.test(r390Content.best) && r390Content.cardH <= 490,
    JSON.stringify({ ui: { header: r390.header, sw: r390.sw, stage: r390.stage, ready: r390.ready, hitHeader: r390.hitHeader, hitSwitch: r390.hitSwitch, readyBg: r390.readyBg, scrollY: r390.scrollY }, content: r390Content }));

  await click('[data-ult-pick="whale-rush"]');
  await sleep(60);
  const ultSwitch = await js(`({ active: document.querySelector('[data-ult-pick="whale-rush"]').classList.contains('is-active'), old: document.querySelector('[data-ult-pick="sugar-overload"]').classList.contains('is-active'), desc: document.querySelector('[data-ult-desc]').textContent.trim() })`);
  await click('[data-contract-pick="hard-candy"]');
  await sleep(60);
  const contractSwitch = await js(`({ active: document.querySelector('[data-contract-pick="hard-candy"]').classList.contains('is-active'), desc: document.querySelector('[data-contract-desc]').textContent.trim(), cid: document.querySelector('.mod-toybox-root').__toybox.snapshot().contractId })`);
  await click('[data-contract-pick="none"]');
  await click('[data-ult-pick="sugar-overload"]');
  await sleep(50);
  check('v9 开始界面选择交互：切换开局大招/挑战契约高亮唯一且仅显示当前选中项一句短说明/难度修正（描述随之更新）',
    ultSwitch.active && !ultSwitch.old && /大肥鲸|鲸/.test(ultSwitch.desc) && ultSwitch.desc.length <= 36
      && contractSwitch.active && /15%/.test(contractSwitch.desc) && contractSwitch.cid === 'hard-candy',
    JSON.stringify({ ultSwitch, contractSwitch }));

  await t.shot('v9-ready-390.png');

  /* ---- 点击开始：舞台缓动展开 + 自动平滑滚动贴顶 + 展开后锁页 ---- */
  await click('[data-start]');
  await sleep(120);
  const midUi = await readUiV9();
  const midExtra = await js(`(() => { const stage = document.querySelector('.mod-toybox-stage'); const canvas = document.querySelector('[data-canvas]'); const btn = document.querySelector('[data-start]'); const s = document.querySelector('.mod-toybox-root').__toybox.snapshot(); return { transitioning: stage.classList.contains('is-expanding'), canvasOpacity: Number(getComputedStyle(canvas).opacity), startDisabled: btn.disabled, phase: s.phase, layout: s.layout }; })()`);
  // 防重复点击：展开期间再次点击不启动第二次流程
  await js(`(() => { const b = document.querySelector('[data-start]'); b.click(); b.click(); return true; })()`);
  await sleep(30);
  const midDup = await js(`(() => { const s = document.querySelector('.mod-toybox-root').__toybox.snapshot(); return { phase: s.phase, expanding: s.layout.expanding, expandingAttr: document.querySelector('.mod-toybox-root').dataset.expanding || '' }; })()`);
  await t.shot('v9-mid-390.png');
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3000);
  await sleep(360);
  const wpnUi = await readUiV9();
  await t.shot('v9-weapon-390.png');
  // 展开完成后进入武器三选一；选择武器进入战斗
  await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
  await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3000);
  await sleep(260);
  const playUi = await readUiV9();
  await t.shot('v9-play-390.png');
  const expStage = playUi.stage;
  const expSize = playUi.stageSize;
  check('v9 点击开始：舞台 480ms 纵向缓动展开（画布展开前隐藏不拉伸、不可重复触发），完成后导航+切换栏贴顶、舞台精确填满剩余视口、像素 1:1 整数 2× 无变形且有动态高世界',
    midExtra.transitioning && midExtra.phase === 'ready' && midExtra.startDisabled === true && midExtra.canvasOpacity <= 0.05
      && midUi.stage.h > r390.stage.h + 8 && midUi.stage.h < expStage.h - 8
      && midDup.phase === 'ready' && midDup.expanding === true
      && wpnUi.phase === 'weapon' && playUi.phase === 'playing'
      && playUi.header.top === 0 && Math.abs(playUi.sw.top - playUi.header.bottom) <= 1
      && Math.abs(expStage.top - playUi.sw.bottom) <= 1 && Math.abs(expStage.bottom - playUi.vp[1]) <= 1
      && Math.abs(expStage.left - 4) <= 1 && Math.abs(expStage.right - (playUi.vp[0] - 4)) <= 1
      && playUi.footer.top >= playUi.vp[1] - 1 && playUi.detailHeader.top < playUi.header.bottom
      && playUi.hitHeader.inHeader && playUi.hitSwitch.inSwitch && playUi.swOverflow <= 0
      && playUi.layout.expanded === true && playUi.layout.expanding === false && playUi.layout.locked === true
      && playUi.locked === '1' && playUi.expandingAttr === ''
      && playUi.canvasCss[0] === playUi.backing[0] && playUi.canvasCss[1] === playUi.backing[1]
      && expSize.pixelScale === 2 && expSize.view === 'tall'
      && Math.abs(expSize.vis[0] * 2 - expSize.backing[0]) <= 1 && Math.abs(expSize.vis[1] * 2 - expSize.backing[1]) <= 1
      && Math.abs(playUi.canvasCss[0] / playUi.canvasCss[1] - expSize.vis[0] / expSize.vis[1]) <= 0.003
      && expSize.world[0] === 368 && expSize.world[1] >= 320 && expSize.bounds.bottom === expSize.world[1] - 10
      && expSize.outer[0] === expStage.w && expSize.outer[1] === expStage.h,
    JSON.stringify({ readyH: r390.stage.h, mid: { stage: midUi.stage, extra: midExtra }, dup: midDup, stage: expStage, size: expSize, sw: playUi.sw, header: playUi.header, footer: playUi.footer, layout: playUi.layout }));

  // 展开/点击开始后，重复布局校准稳定（不二次跳动）
  await sleep(260);
  const stableUi = await readUiV9();
  check('v9 展开后定位稳定：延时校准后滚动位置/舞台贴顶贴底不跳动，加载完成后保持；页面无横向溢出',
    Math.abs(stableUi.stage.top - playUi.stage.top) <= 1 && Math.abs(stableUi.stage.bottom - playUi.stage.bottom) <= 1
      && Math.abs(stableUi.scrollY - playUi.scrollY) <= 1 && stableUi.scrollY <= stableUi.stage.top + 500
      && stableUi.swOverflow <= 0 && Math.abs(stableUi.stage.h - (stableUi.vp[1] - stableUi.sw.bottom)) <= 1,
    JSON.stringify({ before: { top: playUi.stage.top, bottom: playUi.stage.bottom, scrollY: playUi.scrollY }, after: { top: stableUi.stage.top, bottom: stableUi.stage.bottom, scrollY: stableUi.scrollY }, vp: stableUi.vp }));

  /* ---- 页面滚动锁定 + 顶部导航/切换栏在战斗中可点 + 手势不穿透 ---- */
  const pinnedY = playUi.scrollY;
  await js(`window.scrollTo(0, 0)`);
  await sleep(120);
  const afterForceScroll = await js(`Math.round(scrollY)`);
  const gestureGuard = await js(`(() => {
    const stage = document.querySelector('.mod-toybox-stage');
    const canvas = document.querySelector('[data-canvas]');
    const w = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    stage.dispatchEvent(w);
    const tm = new Event('touchmove', { bubbles: true, cancelable: true });
    canvas.dispatchEvent(tm);
    const root = document.querySelector('.mod-toybox-root');
    const cs = getComputedStyle(root);
    return { wheelBlocked: w.defaultPrevented, touchBlocked: tm.defaultPrevented, rootTouch: cs.touchAction, rootOverscroll: cs.overscrollBehaviorY, canvasTouch: getComputedStyle(canvas).touchAction };
  })()`);
  const afterGuardUi = await readUiV9();
  check('v9 战斗中禁止页面滚动/回弹穿透：强制滚动被拉回贴顶位置，wheel/touchmove 被拦截，root/canvas touch-action:none，顶部导航与切换框仍可正常点按',
    Math.abs(afterForceScroll - pinnedY) <= 1 && gestureGuard.wheelBlocked && gestureGuard.touchBlocked
      && gestureGuard.rootTouch === 'none' && gestureGuard.rootOverscroll === 'none' && gestureGuard.canvasTouch === 'none'
      && afterGuardUi.hitHeader.inHeader && afterGuardUi.hitSwitch.inSwitch && Math.abs(afterGuardUi.scrollY - pinnedY) <= 1,
    JSON.stringify({ pinnedY, afterForceScroll, gestureGuard, hits: [afterGuardUi.hitHeader, afterGuardUi.hitSwitch] }));

  // 恢复 390 战斗页供后续摇杆/血条/BOSS 机制测试
  await hook(`startWith('peashooter')`);
  await sleep(80);
  await hook('freezeWaveSpawns()');
  await hook('killAll()');

  /* ---- 摄像机、刷怪、自动锁敌与移动停火 ---- */
  await hook(`startWith('peashooter')`);
  await hook('freezeWaveSpawns()');
  await hook('killAll()');
  await hook('setPlayerPos(184, 160, true)');
  await sleep(80);
  const camCenter = (await snap()).camera;
  await hook('setPlayerPos(25, 160, true)');
  const camLeft = (await snap()).camera;
  await hook('setPlayerPos(340, 160, true)');
  const camRight = (await snap()).camera;
  await hook('setPlayerPos(184, 300, true)');
  const camBottom = (await snap()).camera;
  await hook('setPlayerPos(184, 70, true)');
  const camTop = (await snap()).camera;
  const camWorldH = (await snap()).stageSize.worldHeight;
  check('v9 摄像机：水平跟随并夹紧左右边界（不露地图外空白），纵向随动态高世界（≥320）夹紧且不越界',
    camCenter.x > 60 && camCenter.x < 100 && camCenter.y >= 0 && camCenter.y <= 4
      && camLeft.x === 0 && camRight.x === camRight.maxX && Math.abs(camRight.x + camRight.w - 368) <= 0.01
      && Math.abs(camBottom.y - camBottom.maxY) <= 0.01 && Math.abs(camBottom.y + camBottom.h - camWorldH) <= 0.01 && camTop.y === 0
      && camWorldH >= 320 && camWorldH === 354,
    JSON.stringify({ camWorldH, camCenter, camLeft, camRight, camBottom, camTop }));

  await hook('setPlayerPos(330, 240, true)');
  for (let i = 0; i < 6; i += 1) await hook(`spawnEnemy('spring')`);
  await sleep(60);
  const spawnSnap = await snap();
  const camAtSpawn = spawnSnap.camera;
  const spawned = spawnSnap.enemies.filter((e) => e.type === 'spring');
  const spawnTop = spawnSnap.stageSize.bounds.top;
  const spawnBottom = spawnSnap.stageSize.bounds.bottom;
  check('v9/v10 移动端窄视口刷怪：波次/主动生成优先落在当前镜头可见且在世界动态边界内的可行走区域（顶部按 v10 边界 4 贴顶，不再隐藏整条可见区域），不刷到不可见卡死区',
    spawned.length >= 4 && spawnTop === 4 && spawned.every((e) => e.x >= camAtSpawn.x && e.x <= camAtSpawn.x + camAtSpawn.w
      && e.y >= Math.max(camAtSpawn.y, spawnTop) - 0.01 && e.y <= Math.min(camAtSpawn.y + camAtSpawn.h, spawnBottom)),
    JSON.stringify({ cam: camAtSpawn, top: spawnTop, bottom: spawnBottom, enemies: spawned.map((e) => [Math.round(e.x), Math.round(e.y)]) }));

  await hook('killAll()');
  await hook('clearObstacles()');
  await hook('setPlayerPos(184, 120, true)');
  await hook(`spawnEnemy('cannon', 330, 120, { hpMult: 50 })`);
  await sleep(100);
  const shotsBeforeOff = (await snap()).stats.shots;
  await hook('advance(0.45)');
  const offSnap = await snap();
  check('v8 自动瞄准不锁屏幕外目标：只存在镜头外敌人时保持待机、不空射',
    offSnap.autoAim.active === false && offSnap.autoAim.targetId === 0 && offSnap.stats.shots === shotsBeforeOff && offSnap.enemies.length === 1,
    JSON.stringify({ autoAim: offSnap.autoAim, shots: [shotsBeforeOff, offSnap.stats.shots], enemy: offSnap.enemies[0] && [offSnap.enemies[0].x, offSnap.enemies[0].y], all: offSnap.enemies.map((e) => [e.id, e.type, Math.round(e.x), Math.round(e.y)]) }));

  await hook('killAll()');
  await hook('setPlayerPos(184, 120, true)');
  await hook(`spawnEnemy('cannon', 232, 118, { hpMult: 50 })`);
  await sleep(80);
  const shotsIdle0 = (await snap()).stats.shots;
  await hook('advance(0.4)');
  const idleAutoSnap = await snap();
  check('v8 静止自动锁敌开火：锁定屏幕内最近敌人并命中掉血',
    idleAutoSnap.autoAim.active === true && idleAutoSnap.autoAim.targetId > 0 && idleAutoSnap.stats.shots > shotsIdle0
      && idleAutoSnap.enemies[0].hp < idleAutoSnap.enemies[0].maxHp - 1,
    JSON.stringify({ autoAim: idleAutoSnap.autoAim, shots: [shotsIdle0, idleAutoSnap.stats.shots], enemyHp: idleAutoSnap.enemies[0] && [idleAutoSnap.enemies[0].hp, idleAutoSnap.enemies[0].maxHp] }));

  /* ---- 动态半透明摇杆 ---- */
  const stageRect = await js(`(() => { const r = document.querySelector('.mod-toybox-stage').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
  const upperX = stageRect.left + stageRect.width * 0.5;
  const upperY = stageRect.top + stageRect.height * 0.24;
  const preUpper = (await snap()).player;
  await t.touch('touchStart', [{ x: upperX, y: upperY, id: 1 }]);
  await sleep(120);
  const upperStick = await js(`(() => { const el = document.querySelector('.mod-toybox-mtouch .mod-toybox-mstick'); const r = el.getBoundingClientRect(); const s = document.querySelector('.mod-toybox-root').__toybox.snapshot(); return { visible: el.classList.contains('is-visible'), active: s.sticks.move.active, rect: [Math.round(r.left), Math.round(r.top)], x: s.player.x, y: s.player.y }; })()`);
  await t.touch('touchEnd', []);
  await sleep(80);
  check('v8 动态摇杆：默认隐藏；上半屏触摸不唤出摇杆、不触发移动',
    upperStick.visible === false && upperStick.active === false && Math.abs(upperStick.x - preUpper.x) < 0.6 && Math.abs(upperStick.y - preUpper.y) < 0.6,
    JSON.stringify(upperStick));

  const lowerX = stageRect.left + stageRect.width * 0.42;
  const lowerY = stageRect.top + stageRect.height * 0.72;
  await t.touch('touchStart', [{ x: lowerX, y: lowerY, id: 1 }]);
  await sleep(320);
  const stickOn = await js(`(() => { const el = document.querySelector('.mod-toybox-mtouch .mod-toybox-mstick'); const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); const s = document.querySelector('.mod-toybox-root').__toybox.snapshot(); return { visible: el.classList.contains('is-visible'), active: el.classList.contains('is-active'), opacity: Number(cs.opacity), cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), w: Math.round(r.width), snap: s.sticks.move, px: s.player.x, camX: s.camera.x, shots: s.stats.shots }; })()`);
  await t.touch('touchMove', [{ x: lowerX + 42, y: lowerY, id: 1 }]);
  await sleep(110);
  const stickDrag = await snap();
  const stickAfterDrag = await js(`(() => { const el = document.querySelector('.mod-toybox-mstick-knob'); const elStick = document.querySelector('.mod-toybox-mtouch .mod-toybox-mstick'); const s = document.querySelector('.mod-toybox-root').__toybox.snapshot(); return { knob: el.style.transform, activeClass: elStick.classList.contains('is-active'), stick: s.sticks.move }; })()`);
  const shotsMove0 = stickDrag.stats.shots;
  const pxMove0 = stickDrag.player.x;
  const camMove0 = stickDrag.camera.x;
  await hook('advance(0.22)');
  const movedSnap = await snap();
  check('v8 下半屏任意位置动态摇杆：按下即在触点出现半透明糖果摇杆并高亮，拖动使主角移动、镜头水平跟随，移动时停火',
    stickOn.visible && stickOn.active && stickOn.opacity >= 0.5 && Math.abs(stickOn.cx - Math.round(lowerX)) <= 4 && Math.abs(stickOn.cy - Math.round(lowerY)) <= 4 && stickOn.w >= 70
      && stickAfterDrag.knob && stickAfterDrag.knob !== 'translate(0px, 0px)' && stickAfterDrag.stick.dx > 0.6
      && movedSnap.player.x > pxMove0 + 2 && movedSnap.camera.x > camMove0
      && movedSnap.player.moving === true && movedSnap.autoAim.active === false && movedSnap.stats.shots === shotsMove0
      && movedSnap.player.x <= 353 && movedSnap.camera.x <= movedSnap.camera.maxX,
    JSON.stringify({ stickOn, knot: stickAfterDrag, moved: { x: [pxMove0, movedSnap.player.x], cam: [camMove0, movedSnap.camera.x], moving: movedSnap.player.moving, autoAim: movedSnap.autoAim.active, shots: [shotsMove0, movedSnap.stats.shots] } }));

  await t.touch('touchEnd', []);
  await sleep(140);
  const releaseSnap = await snap();
  const releaseDom = await js(`(() => { const el = document.querySelector('.mod-toybox-mtouch .mod-toybox-mstick'); return { visible: el.classList.contains('is-visible'), release: el.classList.contains('is-release'), active: el.classList.contains('is-active'), opacity: Number(getComputedStyle(el).opacity) }; })()`);
  await sleep(1050);
  const holdDom = await js(`(() => { const el = document.querySelector('.mod-toybox-mtouch .mod-toybox-mstick'); return { visible: el.classList.contains('is-visible'), opacity: Number(getComputedStyle(el).opacity) }; })()`);
  await sleep(750);
  const fadedDom = await js(`(() => { const el = document.querySelector('.mod-toybox-mtouch .mod-toybox-mstick'); return { visible: el.classList.contains('is-visible'), release: el.classList.contains('is-release'), opacity: Number(getComputedStyle(el).opacity) }; })()`);
  check('v8 摇杆松手：立即回中并短暂半透明保留，约 1.5s 无操作后自动淡出消失，再次触摸可重新出现',
    releaseSnap.sticks.move.active === false && releaseSnap.sticks.move.dx === 0 && releaseSnap.sticks.move.dy === 0
      && releaseDom.visible === true && releaseDom.release === true && releaseDom.opacity > 0.2
      && holdDom.visible === true && holdDom.opacity > 0.2
      && fadedDom.visible === false && fadedDom.release === false && fadedDom.opacity <= 0.05,
    JSON.stringify({ releaseSnap: releaseSnap.sticks.move, releaseDom, holdDom, fadedDom }));

  await hook('advance(0.25)');
  const preAuto = await snap();
  const shotsAfterRel0 = preAuto.stats.shots;
  await hook('advance(0.5)');
  const autoAfterRel = await snap();
  const aliveTarget = autoAfterRel.enemies.find((e) => e.hp > 0 && e.type === 'cannon');
  check('v8 摇杆回中停下后自动重新锁敌开火（屏幕内可见目标），无残留移动输入',
    autoAfterRel.autoAim.active === true && autoAfterRel.player.moving === false && autoAfterRel.stats.shots > shotsAfterRel0
      && aliveTarget && aliveTarget.hp < aliveTarget.maxHp,
    JSON.stringify({ autoAim: autoAfterRel.autoAim, moving: autoAfterRel.player.moving, shots: [shotsAfterRel0, autoAfterRel.stats.shots], targetHp: aliveTarget && [aliveTarget.hp, aliveTarget.maxHp] }));

  /* ---- 主角头顶血条 ---- */
  await hook(`startWith('peashooter')`);
  await sleep(50);
  await hook('freezeWaveSpawns()');
  await hook('killAll()');
  await hook('setPlayerPos(184, 160, true)');
  await hook('advance(3.1)');
  const hpIdle = (await snap()).player;
  await hook('damagePlayer(12)');
  const hpHurt = (await snap()).player;
  await hook('advance(2.6)');
  const hpIdle2 = (await snap()).player;
  await hook(`spawnPickup('strawberry', 184, 160)`);
  await hook('advance(0.06)');
  const hpHeal = (await snap()).player;
  check('v8 主角头顶血条节奏：长时间未受伤自动隐藏，受伤显示并白闪，回血重新显示并亮绿反馈（无文字）',
    hpIdle.hpBarTimer === 0 && hpHurt.hpBarTimer > 0 && hpHurt.hpBarFlash > 0 && hpHurt.hp === 88
      && hpIdle2.hpBarTimer === 0 && hpHeal.hp > 88 && hpHeal.hpBarHeal > 0 && hpHeal.hpBarTimer > 0
      && !/data-m-hp-text/.test(runtimeSrc) && /hpBarTimer/.test(renderSrc) && /lastHpShown/.test(runtimeSrc),
    JSON.stringify({ idle: hpIdle.hpBarTimer, hurt: { timer: hpHurt.hpBarTimer, flash: hpHurt.hpBarFlash, hp: hpHurt.hp }, heal: { hp: hpHeal.hp, timer: hpHeal.hpBarTimer, heal: hpHeal.hpBarHeal } }));

  const hpBeforeUp = (await snap()).player;
  await hook(`addCard('berry-cake')`);
  await hook(`addCard('berry-cake')`);
  const hpAfterUp = (await snap()).player;
  check('v8 血条随生命上限细分：上限提升后总宽度固定（27px），仅内部格数增加并封顶 20 格',
    hpAfterUp.maxHp > hpBeforeUp.maxHp && hpAfterUp.hpBarSegments > hpBeforeUp.hpBarSegments
      && hpAfterUp.hpBarSegments <= 20 && hpBeforeUp.hpBarSegments >= 6
      && /const W = 27/.test(renderSrc) && /Math\.min\(20/.test(renderSrc),
    JSON.stringify({ before: [hpBeforeUp.maxHp, hpBeforeUp.hpBarSegments], after: [hpAfterUp.maxHp, hpAfterUp.hpBarSegments] }));

  /* ---- 顶部极简 HUD、暂停浮层收纳与满充能大招 ---- */
  await hook(`startWith('peashooter')`);
  await sleep(50);
  await hook('freezeWaveSpawns()');
  await hook('killAll()');
  await hook('setUltEnergy(9999)');
  await sleep(140);
  const ultReady = await js(`(() => { const b = document.querySelector('[data-ult-btn]'); const f = document.querySelector('[data-m-ult-fill]'); return { ready: b.classList.contains('is-ready'), label: document.querySelector('[data-m-ult-label]').textContent, width: f.style.width }; })()`);
  await click('[data-pause-btn]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'paused'`, 2000);
  const pauseMobile = await js(`(() => { const m = document.querySelector('[data-pause-modal]'); const t = m ? m.textContent : ''; return { text: t, sfx: Boolean(document.querySelector('[data-setting-sfx]')), music: Boolean(document.querySelector('[data-setting-music]')), shake: Boolean(document.querySelector('[data-setting-shake]')), fs: Boolean(document.querySelector('[data-setting-fs-fallback]')) }; })()`);
  await click('[data-resume]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'playing'`, 2000);
  await click('[data-ult-btn]');
  await sleep(140);
  const ultCast = await snap();
  check('v8 顶部极简 HUD：大招充能满时细条高亮 READY 且点击可释放；音乐/音效/震动开关收进暂停浮层，不常驻顶部',
    ultReady.ready === true && ultReady.label === 'READY' && ultReady.width === '100%'
      && pauseMobile.music && pauseMobile.sfx && pauseMobile.shake && pauseMobile.fs === false
      && /音乐/.test(pauseMobile.text) && /音效/.test(pauseMobile.text) && /震动/.test(pauseMobile.text)
      && ultCast.ult.used >= 1 && ultCast.ult.ready === false,
    JSON.stringify({ ultReady, pause: { music: pauseMobile.music, sfx: pauseMobile.sfx, shake: pauseMobile.shake, fs: pauseMobile.fs }, ult: ultCast.ult }));

  /* ---- BOSS 专属血条 + 头顶归属标记 + 死亡收场 ---- */
  await hook(`startWith('peashooter')`);
  await sleep(50);
  await hook('freezeWaveSpawns()');
  await hook('killAll()');
  await hook('setPlayerPos(350, 160, true)');
  await t.touch('touchStart', [{ x: lowerX, y: lowerY, id: 1 }]);
  await t.touch('touchMove', [{ x: lowerX + 44, y: lowerY, id: 1 }]);
  await sleep(100);
  await hook('advance(0.06)');
  const bossHold = await snap();
  await hook(`spawnEnemy('boss', 260, 126)`);
  await hook(`setEnemyField(0, 'invuln', 0)`);
  await waitFor(`!document.querySelector('[data-mboss]').hidden`, 1800);
  await sleep(100);
  const readBossHud = () => js(`(() => {
    const el = document.querySelector('[data-mboss]');
    const stage = document.querySelector('.mod-toybox-stage').getBoundingClientRect();
    const mtop = document.querySelector('.mod-toybox-mtop').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const snap = document.querySelector('.mod-toybox-root').__toybox.snapshot();
    const fill = document.querySelector('[data-mboss-fill]');
    const white = document.querySelector('[data-mboss-white]');
    const tubes = [...document.querySelectorAll('[data-mboss-tube]')].map((t) => ({ w: parseFloat(t.style.width || '0'), empty: t.parentElement.classList.contains('is-empty'), active: t.parentElement.classList.contains('is-active') }));
    const cam = snap.camera;
    const playerScreenY = stage.top + ((snap.player.y - cam.y) / snap.stageSize.visibleHeight) * stage.height;
    return {
      hidden: el.hidden, cls: el.className, name: document.querySelector('[data-mboss-name]').textContent, tag: el.querySelector('.mod-toybox-mboss-tag')?.textContent || '',
      phase: document.querySelector('[data-mboss-phase]').textContent, dataPhase: el.dataset.phase || '', pct: document.querySelector('[data-mboss-pct]').textContent,
      fill: parseFloat(fill.style.width || '0'), white: parseFloat(white.style.width || '0'), tubes,
      rect: { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) },
      stage: { w: Math.round(stage.width), h: Math.round(stage.height), top: Math.round(stage.top), bottom: Math.round(stage.bottom), left: Math.round(stage.left), right: Math.round(stage.right) },
      mtopBottom: Math.round(mtop.bottom), playerScreenY: Math.round(playerScreenY), overflow: el.scrollWidth - el.clientWidth,
      hasCrown: Boolean(el.querySelector('.mod-toybox-mboss-badge svg')), bossName: snap.boss && snap.boss.name, bossPhase: snap.boss && snap.boss.phase
    };
  })()`);
  const boss0 = await readBossHud();
  check('v8 BOSS 专属血条：登场即常驻顶部专属区，深色切角终端框+皇冠 BOSS 徽章+名称+阶段/百分比+6 管多血条，不挡主角且不溢出',
    bossHold.autoAim.active === false && boss0.hidden === false && boss0.phase === '阶段 1/3' && parseInt(boss0.pct, 10) >= 95 && boss0.hasCrown && boss0.tag === 'BOSS'
      && boss0.name.length >= 2 && boss0.name === boss0.bossName && boss0.bossPhase === 1
      && boss0.fill >= 95 && boss0.white >= boss0.fill - 1 && boss0.tubes.length === 6 && boss0.tubes.every((t) => t.w >= 90)
      && boss0.rect.left >= boss0.stage.left - 1 && boss0.rect.right <= boss0.stage.right + 1
      && boss0.rect.top >= boss0.mtopBottom - 1 && boss0.rect.bottom < boss0.playerScreenY - 14
      && boss0.overflow <= 0,
    JSON.stringify({ hold: { moving: bossHold.player.moving, autoAim: bossHold.autoAim.active }, boss0 }));

  const bossMaxHp = (await snap()).boss.maxHp;
  await hook(`hurtEnemyAt(0, ${Math.round(bossMaxHp * 0.18)}, { source: 'bullet' })`);
  const hitClassSeen = await waitFor(`document.querySelector('[data-mboss]').classList.contains('is-hit')`, 900);
  const bossHit = await readBossHud();
  await hook(`hurtEnemyAt(0, ${Math.round(bossMaxHp * 0.30)}, { source: 'bullet' })`);
  await hook('advance(0.12)');
  const phaseSeen = await waitFor(`document.querySelector('[data-mboss]').dataset.phase === '2' && document.querySelector('[data-mboss]').classList.contains('is-phase')`, 1800);
  const bossPhase2 = await readBossHud();
  const bossSnapP2 = (await snap()).boss;
  const dbg = await snap();
  check('v8 BOSS 受击与转阶段：延迟白条保留掉血差、受击抖动高亮；血量跌破 68% 进入阶段 2/3 且边框阶段提示变化',
    hitClassSeen && bossHit.rect.w === boss0.rect.w && bossHit.fill < 86 && bossHit.fill > 74 && bossHit.white > bossHit.fill
      && phaseSeen && bossPhase2.phase === '阶段 2/3' && bossPhase2.dataPhase === '2'
      && bossPhase2.fill < 60 && bossPhase2.fill > 42 && bossPhase2.tubes.some((t) => t.w < 100) && bossPhase2.tubes.some((t) => t.w === 0)
      && bossSnapP2 && bossSnapP2.phase === 2,
    JSON.stringify({ hitClassSeen, phaseSeen, hit: { fill: bossHit.fill, white: bossHit.white }, phase2: { phase: bossPhase2.phase, fill: bossPhase2.fill, cls: bossPhase2.cls, tubes: bossPhase2.tubes, snapPhase: bossSnapP2 && bossSnapP2.phase, boss: dbg.boss, enemies: dbg.enemies.map((e) => [e.type, Math.round(e.x), Math.round(e.y), Math.round(e.hp)]) } }));

  await hook('setPlayerPos(184, 160, true)');
  await hook(`setEnemyField(0, 'x', 340)`);
  await hook(`setEnemyField(0, 'y', 70)`);
  await sleep(140);
  const bossOff = await snap();
  const bossOffDom = await readBossHud();
  const bossEnemy = bossOff.enemies.find((e) => e.type === 'boss');
  check('v8 BOSS 短暂离屏时顶部专属血条仍常驻显示（并保留头顶归属标记绘制）',
    bossEnemy && bossEnemy.x >= 330 && bossOff.camera.x < 120 && bossOffDom.hidden === false && bossOffDom.phase === '阶段 2/3'
      && bossOffDom.rect.top >= bossOffDom.mtopBottom - 1 && /drawBossMarker/.test(renderSrc) && /type === 'boss'/.test(renderSrc),
    JSON.stringify({ bossEnemy: bossEnemy && [bossEnemy.x, bossEnemy.y], cam: bossOff.camera, dom: { hidden: bossOffDom.hidden, phase: bossOffDom.phase } }));

  await t.touch('touchEnd', []);
  await sleep(120);
  await hook('killBoss()');
  const dyingSeen = await waitFor(`document.querySelector('[data-mboss]').classList.contains('is-dying')`, 1200);
  const bossDying = await readBossHud();
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'special'`, 3000);
  await js(`document.querySelector('[data-special-idx="0"]')?.click()`);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'playing'`, 2500);
  const cleared = await waitFor(`document.querySelector('[data-mboss]').hidden === true`, 1800);
  const bossCleared = await js(`(() => { const el = document.querySelector('[data-mboss]'); return { hidden: el.hidden, cls: el.className }; })()`);
  check('v8 BOSS 击破收场：血条碎裂淡出显示“击破/0%”并清空多管，选择奖励后 HUD 隐藏且无残留 class',
    dyingSeen && bossDying.phase === '击破' && bossDying.pct === '0%' && bossDying.fill === 0 && bossDying.white === 0
      && bossDying.tubes.every((t) => t.w === 0 && t.empty) && /is-dying/.test(bossDying.cls)
      && cleared && bossCleared.hidden === true && !/is-dying|is-hit|is-phase/.test(bossCleared.cls),
    JSON.stringify({ dyingSeen, dying: { phase: bossDying.phase, pct: bossDying.pct, cls: bossDying.cls, tubes: bossDying.tubes }, cleared, bossCleared }));

  /* ---- 升级节奏：先 LEVEL UP 再缓慢淡入三选一 ---- */
  await hook(`startWith('peashooter')`);
  await sleep(60);
  await hook('freezeWaveSpawns()');
  await hook('killAll()');
  await hook('maxCharge()');
  const upNow = await snap();
  const levelNow = await js(`(() => { const lv = document.querySelector('[data-levelup]'); const stage = document.querySelector('.mod-toybox-stage').getBoundingClientRect(); const r = lv ? lv.getBoundingClientRect() : null; const card = document.querySelector('[data-card-modal]'); return { levelHidden: lv ? lv.hidden : true, levelCls: lv ? lv.className : '', levelText: lv ? lv.textContent.trim() : '', rect: r ? { w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= stage.left - 1 && r.right <= stage.right + 1 && r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1 } : null, cardHidden: card.hidden, cardsVisible: document.querySelectorAll('[data-card-id]').length }; })()`);
  const revealed = await waitFor(`document.querySelector('[data-card-modal]').hidden === false`, 1800);
  const afterReveal = await snap();
  const revealDom = await js(`(() => { const lv = document.querySelector('[data-levelup]'); const panel = document.querySelector('.mod-toybox-panel-card'); return { levelHidden: lv.hidden, reveal: panel.parentElement.classList.contains('is-reveal') || panel.classList.contains('is-reveal'), locked: document.querySelector('.mod-toybox-root').__toybox.snapshot().cardLocked }; })()`);
  await waitCardReady();
  await js(`document.querySelector('[data-card-idx="0"]').click()`);
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'playing'`, 2000);
  const afterPick = await snap();
  check('v8 升级节奏：升级先停止战斗并在主角附近播放像素 LEVEL UP（卡片仍隐藏），约 680ms 后缓慢淡入三选一并保留锁定防误触，选卡后正常继续',
    upNow.phase === 'card' && upNow.overlays.card === false && levelNow.levelHidden === false && /LEVEL UP/.test(levelNow.levelText)
      && /is-play/.test(levelNow.levelCls) && levelNow.cardHidden === true && levelNow.rect && levelNow.rect.w > 40 && levelNow.rect.h >= 16
      && revealed && afterReveal.phase === 'card' && afterReveal.cardLocked === true
      && revealDom.levelHidden === true && revealDom.locked === true && afterPick.phase === 'playing' && afterPick.player.hp > 0,
    JSON.stringify({ now: { phase: upNow.phase, card: upNow.overlays.card, level: levelNow, revealed }, revealDom, picked: afterPick.phase }));

  /* ---- v9 局内暂停界面（390×844）：糖果风两 Tab、内部滚动、底部固定、二次确认重开/退出 ---- */
  await hook(`addCard('light-soles')`);
  await hook(`addCard('ghost-candy')`);
  await hook(`addCard('big-bean')`);
  await hook(`addSpecial('demon-pact')`);
  await click('[data-pause-btn]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'paused'`, 2000);
  await sleep(140);
  const p390 = await js(`(() => {
    const rect = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
    const modal = document.querySelector('[data-pause-modal]');
    const panel = document.querySelector('.mod-toybox-panel-pause');
    const body = document.querySelector('[data-pause-body]');
    const cards = document.querySelector('[data-pause-cards]');
    const foot = document.querySelector('.mod-toybox-pause-foot');
    const resume = document.querySelector('[data-resume]');
    const codex = document.querySelector('[data-pause-codex]');
    const restart = document.querySelector('[data-restart]');
    const quit = document.querySelector('[data-quit]');
    const sw = document.querySelector('[data-game-switch-bar]');
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return e ? Boolean(e.closest('[data-game-switch-bar]')) : false; };
    const swR = sw.getBoundingClientRect();
    const cs = getComputedStyle(panel);
    const range = document.querySelector('[data-setting-sfx-vol]');
    const rangeCs = getComputedStyle(range);
    return {
      phase: document.querySelector('.mod-toybox-root').__toybox.snapshot().phase,
      hasRaf: document.querySelector('.mod-toybox-root').__toybox.snapshot().hasRaf,
      modalHidden: modal.hidden, modalTop: Math.round(modal.getBoundingClientRect().top), swBottom: Math.round(swR.bottom), hitSwitch: hit(swR.left + swR.width / 2, swR.top + swR.height / 2),
      panel: rect(panel), body: rect(body), foot: rect(foot), resume: rect(resume), codex: rect(codex), restart: rect(restart), quit: rect(quit),
      title: panel.querySelector('h4')?.textContent.trim() || '', kicker: panel.querySelector('.mod-toybox-panel-kicker')?.textContent.trim() || '', sub: document.querySelector('[data-pause-sub]')?.textContent.trim() || '',
      tabs: [...panel.querySelectorAll('[data-pause-tab]')].map((b) => ({ id: b.dataset.pauseTab, text: b.textContent.trim(), active: b.classList.contains('is-active'), selected: b.getAttribute('aria-selected'), h: Math.round(b.getBoundingClientRect().height) })),
      buildHidden: document.querySelector('[data-pause-pane="build"]').hidden, settingsHidden: document.querySelector('[data-pause-pane="settings"]').hidden,
      buildText: cards.textContent, chips: panel.querySelectorAll('.mod-toybox-pause-chips .mod-toybox-build-chip').length, bondChips: panel.querySelectorAll('.mod-toybox-bond-chip').length,
      buildOverflowY: getComputedStyle(cards).overflowY, buildScroll: [cards.scrollHeight, cards.clientHeight], bodyScroll: [body.scrollHeight, body.clientHeight],
      bg: cs.backgroundColor, radius: parseFloat(cs.borderRadius), borderColor: cs.borderColor,
      range: { w: Math.round(range.getBoundingClientRect().width), h: Math.round(range.getBoundingClientRect().height), appearance: rangeCs.webkitAppearance || rangeCs.appearance, bg: rangeCs.backgroundColor },
      vp: [innerWidth, innerHeight]
    };
  })()`);
  check('v9 390×844 暂停界面：糖果奶油面板/深棕描边，固定标题“暂停一下/糖豆工坊暂时停工”，本局构筑与设置两 Tab，构筑糖果标签展示卡牌/神魔契约/羁绊且内部可滚，底部继续闯关/查看图鉴固定可见、重开/返回准备为小入口',
    p390.phase === 'paused' && p390.hasRaf === false && p390.modalHidden === false && p390.modalTop === p390.swBottom && p390.hitSwitch === true
      && p390.title === '暂停一下' && /PAUSED/i.test(p390.kicker) && p390.sub === '糖豆工坊暂时停工。'
      && p390.tabs.length === 2 && p390.tabs[0].text === '本局构筑' && p390.tabs[1].text === '设置'
      && p390.tabs[0].active && p390.tabs[0].selected === 'true' && p390.tabs.every((t) => t.h >= 44)
      && p390.buildHidden === false && p390.settingsHidden === true
      && /跳跳糖鞋/.test(p390.buildText) && /幽灵糖/.test(p390.buildText) && /大号糖豆/.test(p390.buildText) && /血肉契约/.test(p390.buildText) && /灵异茶会/.test(p390.buildText)
      && p390.chips >= 4 && p390.bondChips >= 1 && p390.buildOverflowY === 'auto'
      && p390.panel.top >= p390.swBottom && p390.panel.bottom <= p390.vp[1] && p390.panel.left >= 0 && p390.panel.right <= p390.vp[0]
      && p390.body.h >= 80 && p390.foot.bottom <= p390.panel.bottom && p390.foot.top <= p390.panel.bottom - 40
      && p390.resume.bottom <= p390.vp[1] - 4 && p390.resume.top >= p390.foot.top && p390.resume.h >= 44
      && p390.codex.bottom <= p390.vp[1] - 4 && p390.codex.h >= 44 && p390.restart.h >= 24 && p390.quit.h >= 24
      && p390.bg !== 'rgba(0, 0, 0, 0)' && p390.radius >= 12,
    JSON.stringify(p390));

  await click('[data-pause-tab="settings"]');
  await sleep(100);
  const set390 = await js(`(() => {
    const pane = document.querySelector('[data-pause-pane="settings"]');
    const foot = document.querySelector('.mod-toybox-pause-foot').getBoundingClientRect();
    const resume = document.querySelector('[data-resume]').getBoundingClientRect();
    const range = document.querySelector('[data-setting-sfx-vol]');
    const val0 = range.value;
    range.value = '55';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    const rec = JSON.parse(localStorage.getItem('mod-toybox-blaster-records-v1') || '{}');
    const toggles = { music: Boolean(document.querySelector('[data-setting-music]')), sfx: Boolean(document.querySelector('[data-setting-sfx]')), shake: Boolean(document.querySelector('[data-setting-shake]')), stick: Boolean(document.querySelector('[data-setting-stick-scale]')), opacity: Boolean(document.querySelector('[data-setting-opacity]')), autoFire: Boolean(document.querySelector('[data-setting-auto-fire]')), aim: Boolean(document.querySelector('[data-setting-aim-assist]')), damage: Boolean(document.querySelector('[data-setting-damage]')), lowhp: Boolean(document.querySelector('[data-setting-lowhp]')) };
    const footBefore = Math.round(foot.top);
    pane.scrollTop = 9999;
    const footAfter = Math.round(document.querySelector('.mod-toybox-pause-foot').getBoundingClientRect().top);
    return { hidden: pane.hidden, buildHidden: document.querySelector('[data-pause-pane="build"]').hidden, tabActive: document.querySelector('[data-pause-tab="settings"]').classList.contains('is-active'), scroll: [pane.scrollHeight, pane.clientHeight, pane.scrollTop], footBefore, footAfter, resumeTop: Math.round(resume.top), resumeBottom: Math.round(resume.bottom), val0, val1: range.value, sfxVol: rec.sfxVol, toggles, vh: innerHeight, rangeH: Math.round(range.getBoundingClientRect().height) };
  })()`);
  await t.shot('v9-pause-settings-390.png');
  await click('[data-pause-tab="build"]');
  await sleep(80);
  const backBuild = await js(`({ buildVisible: !document.querySelector('[data-pause-pane="build"]').hidden, settingsHidden: document.querySelector('[data-pause-pane="settings"]').hidden, tab: document.querySelector('[data-pause-tab="build"]').classList.contains('is-active') })`);
  check('v9 暂停设置 Tab：音乐/音效/震动/摇杆大小/透明度/自动锁敌/优先威胁/伤害数字/低血量红光控件齐全，自定义细轨道滑块可拖改并持久化，中间区域内部滚动而底部按钮位置不动，可切回本局构筑',
    set390.hidden === false && set390.buildHidden === true && set390.tabActive
      && Object.values(set390.toggles).every(Boolean) && set390.rangeH >= 24
      && set390.val0 !== '55' && set390.val1 === '55' && Math.abs(Number(set390.sfxVol) - 0.55) < 0.001
      && set390.scroll[0] >= set390.scroll[1] && set390.scroll[1] >= 80 && (set390.scroll[0] <= set390.scroll[1] + 2 || set390.scroll[2] > 0)
      && set390.footBefore === set390.footAfter && set390.resumeBottom <= set390.vh - 4 && set390.resumeBottom <= set390.footAfter + 60
      && backBuild.buildVisible && backBuild.settingsHidden && backBuild.tab,
    JSON.stringify(set390));

  // 图鉴从暂停打开 / 关闭回到暂停
  await click('[data-pause-codex]');
  await sleep(120);
  const codexOverlay = (await snap()).overlays;
  await click('[data-codex-close]');
  await sleep(100);
  const backPause390 = (await snap()).overlays;
  check('v9 暂停中查看图鉴：打开图鉴覆盖且仍保持暂停，关闭后回到暂停面板',
    codexOverlay.codex === true && codexOverlay.pause === true && backPause390.codex === false && backPause390.pause === true && (await snap()).phase === 'paused',
    JSON.stringify({ codexOverlay, backPause390 }));

  // 重新开始两段确认
  await click('[data-restart]');
  await sleep(60);
  const restartArmed = await js(`({ text: document.querySelector('[data-restart]').textContent.trim(), armed: document.querySelector('[data-restart]').dataset.armed, phase: document.querySelector('.mod-toybox-root').__toybox.snapshot().phase })`);
  await click('[data-restart]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'playing'`, 2500);
  await sleep(140);
  const afterRestart = await readUiV9();
  const restartSnap = await snap();
  check('v9 暂停“重新开始”两段确认防误触：首次只进入待确认不重开，二次确认后立刻以当前布局重开第 1 波并保持贴顶填满舞台、不残留暂停弹层',
    restartArmed.text === '再点一次确认重开' && restartArmed.armed === '1' && restartArmed.phase === 'paused'
      && restartSnap.phase === 'playing' && restartSnap.wave === 1
      && afterRestart.layout.expanded === true && afterRestart.layout.locked === true
      && Math.abs(afterRestart.stage.top - afterRestart.sw.bottom) <= 1 && Math.abs(afterRestart.stage.bottom - afterRestart.vp[1]) <= 1
      && (await js(`document.querySelector('[data-pause-modal]').hidden`)) === true,
    JSON.stringify({ restartArmed, after: { phase: restartSnap.phase, wave: restartSnap.wave, stage: afterRestart.stage, sw: afterRestart.sw } }));

  // 返回准备两段确认 + 恢复页面滚动与紧凑待机布局
  await click('[data-pause-btn]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'paused'`, 2000);
  await click('[data-quit]');
  await sleep(60);
  const quitArmed = await js(`({ text: document.querySelector('[data-quit]').textContent.trim(), armed: document.querySelector('[data-quit]').dataset.armed, phase: document.querySelector('.mod-toybox-root').__toybox.snapshot().phase })`);
  await click('[data-quit]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'ready'`, 2500);
  await sleep(220);
  const backReady = await readUiV9();
  await js(`window.scrollTo({ top: 0, left: 0, behavior: 'instant' })`);
  await sleep(60);
  const freedScroll = await js(`Math.round(scrollY)`);
  check('v9 暂停“返回准备”两段确认：退出后恢复紧凑待机卡片与原始滚动位置、解除滚动锁（可自由滚动页面），顶部导航/切换栏正常，无残留监听/弹层',
    quitArmed.text === '再点一次确认退出' && quitArmed.armed === '1' && quitArmed.phase === 'paused'
      && backReady.phase === 'ready' && backReady.layout.expanded === false && backReady.layout.locked === false && backReady.locked === ''
      && backReady.ready.bottom <= backReady.vp[1] && backReady.stage.h <= backReady.vp[1] * 0.62
      && backReady.header.top === 0 && backReady.hitHeader.inHeader && backReady.hitSwitch.inSwitch
      && backReady.swOverflow <= 0 && Math.abs(backReady.scrollY - r390.scrollY) <= 3 && freedScroll === 0,
    JSON.stringify({ quitArmed, back: { phase: backReady.phase, layout: backReady.layout, stage: backReady.stage, ready: backReady.ready, scrollY: backReady.scrollY, originalScroll: r390.scrollY, freedScroll } }));

  /* ---- 多视口布局：375×667 / 320×568 / 横屏 844×390 / 桌面 ---- */
  const readBossFit = () => js(`(() => {
    const el = document.querySelector('[data-mboss]');
    const stage = document.querySelector('.mod-toybox-stage').getBoundingClientRect();
    const mtop = document.querySelector('.mod-toybox-mtop').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const snap = document.querySelector('.mod-toybox-root').__toybox.snapshot();
    const cam = snap.camera;
    const playerScreenY = stage.top + ((snap.player.y - cam.y) / snap.stageSize.visibleHeight) * stage.height;
    return { hidden: el.hidden, w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), stageW: Math.round(stage.width), stageLeft: Math.round(stage.left), stageRight: Math.round(stage.right), mtopBottom: Math.round(mtop.bottom), playerScreenY: Math.round(playerScreenY), overflow: el.scrollWidth - el.clientWidth, phase: document.querySelector('[data-mboss-phase]').textContent };
  })()`);
  for (const vp of [{ w: 375, h: 667 }, { w: 320, h: 568 }]) {
    await setViewport(vp.w, vp.h, { mobile: true, touch: true, dpr: 2 });
    await goto('game/toybox-blaster', 750);
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'ready'`, 8000);
    await sleep(380);
    const readyUi = await readUiV9();
    const readyCard = await js(`(() => { const r = document.querySelector('.mod-toybox-ready').getBoundingClientRect(); const s = document.querySelector('[data-start]').getBoundingClientRect(); const c = document.querySelector('[data-open-codex]').getBoundingClientRect(); return { ready: [Math.round(r.top), Math.round(r.bottom)], start: [Math.round(s.top), Math.round(s.bottom), Math.round(s.height)], codex: [Math.round(c.top), Math.round(c.bottom), Math.round(c.height)] }; })()`);
    check(`v9 手机 ${vp.w}×${vp.h} 开始页：舞台保持紧凑待机卡片且完整在一屏内（不裁切不溢出），顶部导航/切换栏可见可点，按钮触控≥44px`,
      readyUi.phase === 'ready' && readyUi.header.top === 0 && readyUi.sw.top >= readyUi.header.bottom - 1 && readyUi.sw.top <= readyUi.header.bottom + 8
        && readyUi.stage.top >= readyUi.sw.bottom - 1 && readyUi.stage.h <= vp.h * 0.8
        && readyUi.ready.bottom <= vp.h && readyCard.start[1] <= vp.h && readyCard.ready[1] <= vp.h
        && readyUi.stage.w >= vp.w - 14 && readyCard.start[2] >= 44 && readyCard.codex[2] >= 44
        && readyUi.hitHeader.inHeader && readyUi.hitSwitch.inSwitch && readyUi.swOverflow <= 0
        && readyUi.layout.expanded === false && readyUi.layout.locked === false,
      JSON.stringify({ ui: { header: readyUi.header, sw: readyUi.sw, stage: readyUi.stage, scrollY: readyUi.scrollY, vp: readyUi.vp }, readyCard }));

    await click('[data-start]');
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'weapon'`, 3500);
    await sleep(80);
    await js(`document.querySelectorAll('[data-weapon-id]')[0].click()`);
    await waitFor(`document.querySelector('.mod-toybox-root')?.__toybox?.snapshot?.().phase === 'playing'`, 3500);
    await sleep(240);
    const lay = await readMobileLayout();
    const playUi = await readUiV9();
    await hook('freezeWaveSpawns()');
    await hook('killAll()');
    await hook('setPlayerPos(184, 160, true)');
    await hook(`spawnEnemy('boss', 236, 126)`);
    await waitFor(`!document.querySelector('[data-mboss]').hidden`, 1800);
    const fit = await readBossFit();
    check(`v9 手机 ${vp.w}×${vp.h} 竖屏：舞台满宽占满切换栏下剩余视口、整数 2× 像素 backing 与 CSS 1:1 无拉伸、动态高世界/边界不露空，顶部仅小透明暂停/得分/大招条，无旧面板/放大，BOSS 条在专属区不换行不挡主角`,
      lay.stage[0] === vp.w - 8 && lay.stage[1] === vp.h - playUi.sw.bottom
        && Math.abs(playUi.stage.top - playUi.sw.bottom) <= 1 && Math.abs(playUi.stage.bottom - vp.h) <= 1
        && playUi.header.top === 0 && playUi.sw.top === playUi.header.bottom && playUi.hitSwitch.inSwitch
        && playUi.footer.top >= vp.h - 1 && playUi.swOverflow <= 0
        && lay.view === 'tall' && lay.pixelScale === 2
        && lay.backing[0] === lay.canvasCss[0] && lay.backing[1] === lay.canvasCss[1]
        && Math.abs(lay.backing[0] - lay.visible[0] * 2) <= 1 && Math.abs(lay.backing[1] - lay.visible[1] * 2) <= 1
        && Math.abs(lay.canvasCss[0] / lay.canvasCss[1] - lay.visible[0] / lay.visible[1]) <= 0.003
        && lay.world[0] === 368 && lay.world[1] >= 320 && lay.bounds.top === 4 && lay.bounds.bottom === lay.world[1] - 10
        && lay.sticks === 1 && lay.stickVisibleClass === false && lay.stickInStage && lay.mtouchInStage && lay.mtopInStage && lay.mtopVisible && lay.mhudDisplay !== 'none' && lay.bossHidden === true
        && Object.values(lay.removed).every((v) => !v) && lay.oldHidden
        && lay.pause && lay.pause.inStage && lay.pause.w >= 32 && lay.pause.h >= 32
        && lay.ult && lay.ult.inStage && lay.ult.w >= 70 && lay.ult.h <= 34
        && lay.scorebox && lay.scorebox.inStage && lay.overflow.every((v) => v <= 0)
        && lay.sw <= lay.iw && lay.rootH <= lay.vh
        && lay.rootTouch === 'none' && lay.rootOverscroll === 'none' && lay.canvasTouch === 'none'
        && fit.hidden === false && fit.phase === '阶段 1/3' && fit.left >= fit.stageLeft - 1 && fit.right <= fit.stageRight + 1
        && fit.top >= fit.mtopBottom - 1 && fit.bottom < fit.playerScreenY - 10 && fit.overflow <= 0,
      JSON.stringify({ lay, play: { header: playUi.header, sw: playUi.sw, stage: playUi.stage, vp: playUi.vp }, fit }));
  }

  /* ---- 横屏 844×390：舞台居中填满剩余高度、暂停紧凑可读、横竖屏切换重算 ---- */
  await setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await enterPlaying('peashooter');
  await sleep(260);
  const landUi = await readUiV9();
  const landLay = await readMobileLayout();
  check('v9 手机横屏 844×390 游玩：导航+切换栏压缩贴顶，舞台占满下方高度并居中（740×282），backing 与 CSS 1:1 整数 2× 不拉伸、世界 368×320 不压缩，无旧面板/横向滚动',
    landUi.header.top === 0 && landUi.header.bottom === landUi.sw.top && Math.abs(landUi.stage.top - landUi.sw.bottom) <= 1 && Math.abs(landUi.stage.bottom - 390) <= 1
      && landUi.stage.w === 740 && Math.abs(landUi.stage.left - 52) <= 1 && Math.abs(landUi.stage.right - 792) <= 1
      && landUi.hitHeader.inHeader && landUi.hitSwitch.inSwitch && landUi.swOverflow <= 0 && landUi.footer.top >= 389
      && landLay.view === 'tall' && landLay.pixelScale === 2
      && landLay.backing[0] === 736 && landLay.backing[1] === 278 && landLay.canvasCss[0] === 736 && landLay.canvasCss[1] === 278
      && landLay.visible[0] === 368 && landLay.visible[1] === 139
      && landLay.world[0] === 368 && landLay.world[1] === 320 && landLay.bounds.top === 4 && landLay.bounds.bottom === 310
      && landLay.sticks === 1 && landLay.stickVisibleClass === false && landLay.oldHidden
      && Object.values(landLay.removed).every((v) => !v) && landLay.overflow.every((v) => v <= 0)
      && landLay.sw <= landLay.iw && landLay.rootH <= landLay.vh
      && landLay.rootTouch === 'none' && landLay.canvasTouch === 'none',
    JSON.stringify({ ui: { header: landUi.header, sw: landUi.sw, stage: landUi.stage, vp: landUi.vp }, lay: { stage: landLay.stage, backing: landLay.backing, canvasCss: landLay.canvasCss, visible: landLay.visible, world: landLay.world } }));

  // 横屏暂停紧凑布局：标题/两 Tab/内容/底部按钮全部在视口内，中间可滚、底部固定
  await click('[data-pause-btn]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'paused'`, 2000);
  await sleep(140);
  const landPause = await js(`(() => {
    const R = (s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) }; };
    const sw = document.querySelector('[data-game-switch-bar]').getBoundingClientRect();
    const panel = R('.mod-toybox-panel-pause'); const body = R('[data-pause-body]'); const foot = R('.mod-toybox-pause-foot'); const resume = R('[data-resume]'); const codexEl = R('[data-pause-codex]');
    return { modalTop: Math.round(document.querySelector('[data-pause-modal]').getBoundingClientRect().top), swBottom: Math.round(sw.bottom), panel, body, foot, resume, codex: codexEl, tabs: [...document.querySelectorAll('[data-pause-tab]')].map((b) => b.textContent.trim()), title: document.querySelector('.mod-toybox-panel-pause h4')?.textContent.trim() || '', hScroll: document.querySelector('.mod-toybox-panel-pause').scrollWidth - document.querySelector('.mod-toybox-panel-pause').clientWidth, vp: [innerWidth, innerHeight] };
  })()`);
  await t.shot('v9-pause-land.png');
  await click('[data-pause-tab="settings"]');
  await sleep(100);
  const landSet = await js(`(() => { const pane = document.querySelector('[data-pause-pane="settings"]'); const foot = document.querySelector('.mod-toybox-pause-foot').getBoundingClientRect(); const r = document.querySelector('[data-setting-sfx-vol]').getBoundingClientRect(); pane.scrollTop = 999; return { hidden: pane.hidden, scroll: [pane.scrollHeight, pane.clientHeight, pane.scrollTop], footBottom: Math.round(foot.bottom), footTop: Math.round(foot.top), range: [Math.round(r.width), Math.round(r.height)], vh: innerHeight }; })()`);
  await t.shot('v9-settings-land.png');
  await click('[data-resume]');
  await waitFor(`document.querySelector('.mod-toybox-root').__toybox.snapshot().phase === 'playing'`, 2000);
  await sleep(80);
  check('v9 手机横屏 844×390 暂停界面：紧凑单行标题+两 Tab+内部滚动内容区+底部继续闯关/查看图鉴固定，全部落在切换栏下方且不换行不溢出，设置区可滚动可操作',
    landPause.modalTop === landPause.swBottom && landPause.panel.top >= landPause.swBottom && landPause.panel.bottom <= landPause.vp[1]
      && landPause.title === '暂停一下' && landPause.tabs.join('|') === '本局构筑|设置'
      && landPause.body.h >= 40 && landPause.foot.bottom <= landPause.panel.bottom
      && landPause.resume.bottom <= landPause.vp[1] - 2 && landPause.codex.bottom <= landPause.vp[1] - 2 && landPause.resume.h >= 36 && landPause.codex.h >= 36
      && landPause.hScroll <= 0 && landPause.panel.w <= 560
      && landSet.hidden === false && landSet.scroll[0] > landSet.scroll[1] && landSet.scroll[1] >= 40 && landSet.scroll[2] > 0
      && landSet.footBottom <= landSet.vh && landSet.footTop < landSet.footBottom && landSet.range[1] >= 24,
    JSON.stringify({ landPause, landSet }));

  // 横竖屏切换：保持展开布局、重新计算舞台/世界与贴顶滚动
  await setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await sleep(320);
  const rotPortraitUi = await readUiV9();
  const rotPortraitLay = await readMobileLayout();
  await setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await sleep(320);
  const rotLandUi = await readUiV9();
  const rotLandLay = await readMobileLayout();
  check('v9 横竖屏切换（已展开战斗中 resize/orientation）：自动重算舞台尺寸、视口、动态世界高度与贴顶滚动，像素保持 1:1 整数 2×，无错位/无横向滚动',
    rotPortraitUi.layout.expanded === true && rotPortraitUi.layout.locked === true
      && Math.abs(rotPortraitUi.stage.top - rotPortraitUi.sw.bottom) <= 1 && Math.abs(rotPortraitUi.stage.bottom - 844) <= 1
      && rotPortraitLay.backing[0] === rotPortraitLay.canvasCss[0] && rotPortraitLay.backing[1] === rotPortraitLay.canvasCss[1]
      && rotPortraitLay.pixelScale === 2 && rotPortraitLay.world[1] === 354 && rotPortraitLay.bounds.bottom === 344
      && rotLandUi.layout.expanded === true && Math.abs(rotLandUi.stage.top - rotLandUi.sw.bottom) <= 1 && Math.abs(rotLandUi.stage.bottom - 390) <= 1
      && rotLandUi.stage.w === 740 && rotLandLay.backing[0] === 736 && rotLandLay.backing[1] === 278
      && rotLandLay.world[1] === 320 && rotLandLay.sw <= rotLandLay.iw && rotPortraitUi.swOverflow <= 0 && rotLandUi.swOverflow <= 0,
    JSON.stringify({ portrait: { stage: rotPortraitUi.stage, sw: rotPortraitUi.sw, backing: rotPortraitLay.backing, canvasCss: rotPortraitLay.canvasCss, world: rotPortraitLay.world, bounds: rotPortraitLay.bounds }, land: { stage: rotLandUi.stage, sw: rotLandUi.sw, backing: rotLandLay.backing, world: rotLandLay.world } }));

  await hook('freezeWaveSpawns()');
  await hook('killAll()');
  await hook('setPlayerPos(184, 148, true)');
  await hook(`spawnEnemy('boss', 236, 118)`);
  await waitFor(`!document.querySelector('[data-mboss]').hidden`, 1800);
  const landFit = await readBossFit();
  check('v9 手机横屏 BOSS 血条仍可读：位于顶部专属区、不换行不溢出、不挡主角',
    landFit.hidden === false && landFit.left >= landFit.stageLeft - 1 && landFit.right <= landFit.stageRight + 1
      && landFit.top >= landFit.mtopBottom - 1 && landFit.bottom < landFit.playerScreenY - 10 && landFit.overflow <= 0,
    JSON.stringify(landFit));

  await setViewport(1280, 800, { mobile: false, touch: false, dpr: 1 });
  await enterPlaying('peashooter');
  await sleep(180);
  const desk = await js(`(() => {
    const root = document.querySelector('.mod-toybox-root');
    const stage = document.querySelector('.mod-toybox-stage').getBoundingClientRect();
    const snap = root.__toybox.snapshot();
    const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.height > 0; };
    return {
      stage: [Math.round(stage.width), Math.round(stage.height)], ratio: Number((stage.width / Math.max(1, stage.height)).toFixed(3)),
      view: snap.stageSize.view, world: [snap.stageSize.worldWidth, snap.stageSize.worldHeight], bounds: snap.stageSize.bounds,
      visible: [snap.stageSize.visibleWidth, snap.stageSize.visibleHeight], pixelScale: snap.stageSize.pixelScale,
      mhudDisplay: getComputedStyle(document.querySelector('.mod-toybox-mhud')).display,
      topbar: vis('.mod-toybox-topbar'), statusbar: vis('.mod-toybox-statusbar'), hints: vis('.mod-toybox-hints'), controls: vis('.mod-toybox-controls'), desktopBoss: document.querySelector('.mod-toybox-boss') !== null,
      touch: snap.touch, inputMode: snap.inputMode, sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      fullscreen: Boolean(document.querySelector('[data-fullscreen]'))
    };
  })()`);
  const deskCanvas = await js(`(() => { const c = document.querySelector('[data-canvas]'); const r = c.getBoundingClientRect(); return { backing: [c.width, c.height], css: [c.clientWidth, c.clientHeight], visual: [Math.round(r.width), Math.round(r.height)] }; })()`);
  check('v9 桌面端 1280×800 回归：保持横长方形 368×207 世界与宽视野、整数 3× 舞台 backing 与 CSS 1:1 无变形、键鼠模式、桌面顶部栏/状态栏正常，移动端 HUD 隐藏且无横向溢出',
    desk.view === 'desktop' && desk.stage[0] === 1110 && desk.stage[1] === 627 && desk.ratio >= 1.7 && desk.ratio <= 1.8
      && desk.world[0] === 368 && desk.world[1] === 207 && desk.bounds.top === 10 && desk.bounds.bottom === 197
      && desk.visible[0] === 368 && desk.visible[1] === 207 && desk.pixelScale === 3
      && deskCanvas.backing[0] === 1104 && deskCanvas.backing[1] === 621 && deskCanvas.css[0] === 1104 && deskCanvas.css[1] === 621
      && desk.mhudDisplay === 'none' && desk.topbar && desk.statusbar && desk.hints && desk.desktopBoss
      && desk.touch === false && desk.inputMode !== 'touch' && desk.sw <= desk.iw && desk.fullscreen === false,
    JSON.stringify({ ...desk, deskCanvas }));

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


