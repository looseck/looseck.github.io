/**
 * 吴一把静态多图版回归：
 * - 6 只猫 × 14 张静态资源齐全
 * - 玩家/对手朝向正确（玩家镜像朝右、对手朝左）
 * - 对手回合开始同步亮招（含雾行千山隐藏招式名时仍做动作）
 * - 六只猫切换后角色资源与对局界面正确加载、桌面与手机无溢出
 * - 正常动效下静态动作层有动画在播
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite, sleep } from './helpers/browser.mjs';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const CAT_IDS = ['laowu', 'jimi', 'meiqiu', 'naigai', 'orion', 'lanpang'];
const STATES = ['idle', 'entry_run', 'entry_land', 'laowu', 'neige', 'ha', 'dodge_jump', 'dodge_land', 'hit', 'charge', 'ult', 'win', 'lose', 'taunt'];
const STATE_BY_TEXT = { 老吴: 'laowu', 内个: 'neige', 哈: 'ha' };
const OUT_DIR = process.env.STATIC_SHOTS_DIR || '';

let failed = 0;
function assert(label, ok, detail = '') {
  if (ok) console.log(`PASS ${label}`);
  else { failed += 1; console.log(`FAIL ${label} :: ${detail}`); }
}

/* 1. static files */
let missing = [];
for (const cat of CAT_IDS) {
  for (const state of STATES) {
    const file = path.join(REPO_ROOT, 'assets', 'wuyiba', 'static', cat, `${state}.webp`);
    if (!fs.existsSync(file) || fs.statSync(file).size < 2000) missing.push(`${cat}/${state}.webp`);
  }
}
assert('6 只猫 × 14 状态静态图（webp）全部存在且非空', missing.length === 0, missing.join(','));

const t = await launchTestSite({ name: 'wuyiba-static' });
let browserFailed = 0;
try {
  /* 2. per-cat reduced-motion sanity + directions */
  t.setViewport(1280, 960, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(true);
  for (const cat of CAT_IDS) {
    await t.goto('game/wuyiba', 450);
    await t.waitFor(`Boolean(document.querySelector('.mod-wuyiba-root'))`, 8000);
    await sleep(160);
    await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="${cat}"]')?.click(); true`);
    await sleep(100);
    await t.js(`document.querySelector('[data-start]').click(); true`);
    const ready = await t.waitFor(`document.querySelector('.mod-wuyiba-root')?.dataset.phase === 'battle' && !document.querySelector('.mod-wuyiba-action')?.disabled`, 5000);
    await sleep(120);
    const info = await t.js(`(() => {
      const rig = document.querySelector('[data-cat-rig="player"]');
      const erig = document.querySelector('[data-cat-rig="enemy"]');
      const active = rig?.querySelector('img.is-on');
      const eactive = erig?.querySelector('img.is-on');
      const pStage = rig?.querySelector('.mod-wuyiba-catstatic');
      const eStage = erig?.querySelector('.mod-wuyiba-catstatic');
      return {
        pSrc: active?.getAttribute('src') || '',
        eSrc: eactive?.getAttribute('src') || '',
        pState: rig?.dataset.wystate || '',
        eState: erig?.dataset.wystate || '',
        pFace: rig?.style.getPropertyValue('--face').trim() || '',
        eFace: erig?.style.getPropertyValue('--face').trim() || '',
        pTransform: pStage ? getComputedStyle(pStage).transform : '',
        eTransform: eStage ? getComputedStyle(eStage).transform : '',
        pLoaded: Boolean(active && active.complete && active.naturalWidth > 0),
        eLoaded: Boolean(eactive && eactive.complete && eactive.naturalWidth > 0),
        enemyText: document.querySelector('[data-enemy-text]')?.textContent || '',
        enemyState: erig?.dataset.wystate || '',
        enemySrc: eactive?.getAttribute('src') || ''
      };
    })()`);
    const expected = STATE_BY_TEXT[info.enemyText.replace(/[！!\s]/g, '')] || '';
    const enemyActionOk = expected ? (info.enemyState === expected && info.enemySrc.includes(`/static/`) && info.enemySrc.includes(`/${expected}.webp`)) : true;
    assert(`${cat}：玩家静态待机、对手回合开始同步亮招、双方朝向正确`,
      ready && info.pSrc.includes(`assets/wuyiba/static/${cat}/idle.webp`) && info.pLoaded && info.eLoaded
      && info.pFace === '-1' && info.eFace === '1'
      && info.pTransform.startsWith('matrix(-1') && info.eTransform.startsWith('matrix(1')
      && enemyActionOk,
      JSON.stringify(info));
  }

  /* 3. normal motion desktop: entry + opponent action + animation running */
  await t.goto('game/wuyiba', 450);
  await t.waitFor(`Boolean(document.querySelector('.mod-wuyiba-root'))`, 8000);
  await t.setReducedMotion(false);
  await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="laowu"]')?.click(); true`);
  await sleep(100);
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await sleep(1010);
  const intro = await t.js(`(() => {
    const p = document.querySelector('[data-cat-rig="player"]');
    const e = document.querySelector('[data-cat-rig="enemy"]');
    return { pState: p?.dataset.wystate, eState: e?.dataset.wystate, pEntering: p?.classList.contains('is-entering'), eEntering: e?.classList.contains('is-entering'),
      pSrc: p?.querySelector('img.is-on')?.getAttribute('src'), eSrc: e?.querySelector('img.is-on')?.getAttribute('src') };
  })()`);
  assert('桌面进场：双方播 entry_run 双帧跑入', intro.pEntering && intro.eEntering && intro.pState === 'entry_run' && intro.eState === 'entry_run'
    && intro.pSrc?.includes('/static/laowu/entry_run.webp') && /\/static\/[a-z]+\/entry_run\.webp/.test(intro.eSrc || ''), JSON.stringify(intro));
  if (OUT_DIR) await t.shot('desktop-entry.png');
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action')?.disabled`, 6000);
  await sleep(140);
  const round1 = await t.js(`(() => {
    const erig = document.querySelector('[data-cat-rig="enemy"]');
    const pStage = document.querySelector('[data-cat-rig="player"] .mod-wuyiba-catstatic');
    const eStage = erig?.querySelector('.mod-wuyiba-catstatic');
    return { eState: erig?.dataset.wystate, eSrc: erig?.querySelector('img.is-on')?.getAttribute('src'),
      eAnim: eStage ? getComputedStyle(eStage).animationName : '', pAnim: pStage ? getComputedStyle(pStage).animationName : '',
      text: document.querySelector('[data-enemy-text]')?.textContent || '' };
  })()`);
  const expectedR1 = STATE_BY_TEXT[round1.text.replace(/[！!\s]/g, '')] || '';
  assert('桌面对局：对手出招动作图与动画已同步上身', ['laowu', 'neige', 'ha'].includes(round1.eState)
    && (!expectedR1 || round1.eState === expectedR1)
    && round1.eAnim.includes('wy-static-') && round1.eSrc.includes(`/static/`)
    && round1.pAnim.includes('wy-static-'),
    JSON.stringify(round1));
  if (OUT_DIR) await t.shot('desktop-battle-round1.png');

  /* 4. mobile 390 */
  t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('game/wuyiba', 500);
  await t.waitFor(`Boolean(document.querySelector('.mod-wuyiba-root'))`, 8000);
  await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="lanpang"]')?.click(); true`);
  await sleep(100);
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action')?.disabled`, 6000);
  await sleep(140);
  const mobile = await t.js(`(() => {
    const rigs = [...document.querySelectorAll('[data-cat-rig]')];
    const stage = document.querySelector('.mod-wuyiba-stage')?.getBoundingClientRect();
    return {
      scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth,
      rigs: rigs.map((r) => { const b = r.getBoundingClientRect(); const img = r.querySelector('img.is-on'); return { state: r.dataset.wystate, src: img?.getAttribute('src'), w: Math.round(b.width), h: Math.round(b.height), inStage: stage ? (b.left >= stage.left - 8 && b.right <= stage.right + 8 && b.bottom <= stage.bottom + 8) : false }; })
    };
  })()`);
  assert('390 手机对局：静态多图与舞台适配、无横向溢出', mobile.scrollW <= mobile.clientW
    && mobile.rigs.length === 2 && mobile.rigs.every((r) => r.w > 60 && r.h > 60 && r.inStage && /\/static\//.test(r.src || '')),
    JSON.stringify(mobile));
  if (OUT_DIR) await t.shot('mobile-battle.png');

  /* 5. mutant fog: forced via Math.random=0.1 -> event fog on round 3, enemy 老吴 action while name hidden */
  t.setViewport(1280, 960, { mobile: false, touch: false, dpr: 1 });
  await t.goto('game/wuyiba', 500);
  await t.waitFor(`Boolean(document.querySelector('.mod-wuyiba-root'))`, 8000);
  await t.setReducedMotion(false);
  await t.js(`document.querySelector('.mod-wuyiba-cat-card[data-cat="laowu"]')?.click(); true`);
  await sleep(80);
  await t.js(`document.querySelector('[data-mode-btn="mutant"]')?.click(); true`);
  await sleep(120);
  await t.js(`Math.random = () => 0.1; true`);
  await t.js(`document.querySelector('[data-start]').click(); true`);
  await t.waitFor(`!document.querySelector('.mod-wuyiba-action')?.disabled`, 6000);
  await sleep(80);
  const r1text = await t.js(`document.querySelector('[data-enemy-text]')?.textContent || ''`);
  await t.js(`document.querySelector('[data-move="hiss"]').click(); true`);
  await t.waitFor(`document.querySelector('[data-round-label]')?.textContent === 'ROUND 2' && !document.querySelector('.mod-wuyiba-action')?.disabled`, 6000);
  await sleep(60);
  await t.js(`document.querySelector('[data-move="hiss"]').click(); true`);
  await t.waitFor(`document.querySelector('[data-round-label]')?.textContent === 'ROUND 3' && !document.querySelector('.mod-wuyiba-action')?.disabled`, 6000);
  await sleep(80);
  const fog = await t.js(`(() => {
    const erig = document.querySelector('[data-cat-rig="enemy"]');
    const stage = erig?.querySelector('.mod-wuyiba-catstatic');
    const bubble = document.querySelector('[data-enemy-bubble]');
    return {
      round: document.querySelector('[data-round-label]')?.textContent,
      text: document.querySelector('[data-enemy-text]')?.textContent || '',
      isFog: bubble?.classList.contains('is-fog') || false,
      tag: document.querySelector('[data-enemy-tag]')?.textContent || '',
      state: erig?.dataset.wystate || '',
      src: erig?.querySelector('img.is-on')?.getAttribute('src') || '',
      anim: stage ? getComputedStyle(stage).animationName : ''
    };
  })()`);
  assert('雾行千山：招式名隐藏为 ？？？ 时对手仍同步做出老吴动作',
    fog.round === 'ROUND 3' && fog.isFog && fog.text.includes('？？？') && fog.state === 'laowu'
    && fog.src.includes('/static/') && fog.src.includes('/laowu.webp') && fog.anim.includes('wy-static-'),
    JSON.stringify({ r1text, fog }));
  if (OUT_DIR) await t.shot('desktop-fog-enemy-action.png');

  browserFailed = t.finish();
  if (t.runtimeErrors.length) browserFailed += t.runtimeErrors.length;
} finally {
  await t.close();
}

const totalFail = failed + browserFailed;
console.log(totalFail === 0 ? 'STATIC ALL PASS' : `STATIC FAILED ${totalFail}`);
process.exit(totalFail === 0 ? 0 : 1);