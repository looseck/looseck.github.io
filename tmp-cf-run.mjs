import { launchTestSite, sleep } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-run' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
await sleep(300);
const H = `document.querySelector('.mod-cf').__cyberFishing`;
const snap = async () => JSON.parse(await t.js(`JSON.stringify(${H}.snapshot())`));
console.log('init', (await snap()).phase, (await snap()).spots);
// 抛竿
await t.js(`document.querySelector('[data-stage]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,clientX:1,clientY:1}));true`);
await t.js(`${H}.tick(700)`);
await t.js(`window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1}));true`);
console.log('phase after release', await t.js(`${H}.tick(500)`));
// 垃圾上鱼（按住但缓慢，垃圾不动）
await t.js(`${H}.forceCatch('junk','expired-token');true`);
await t.js(`${H}.hold(true);true`);
console.log('junk reel phase', await t.js(`${H}.tick(5200)`));
let s = await snap();
console.log('junk result', JSON.stringify({phase:s.phase,kind:s.resultKind,found:s.codex, coins:s.coins}));
console.log('junk text', await t.js(`document.querySelector('[data-result]').textContent.replace(/\\s+/g,' ').trim()`));
// 断线
await t.js(`document.querySelector('[data-again]').click();true`);
await t.js(`${H}.forceCatch('legend');true`);
await t.js(`${H}.hold(true);true`);
console.log('break', await t.js(`${H}.tick(6000)`));
s = await snap();
console.log('break result', JSON.stringify({phase:s.phase,kind:s.resultKind}));
console.log('break text', await t.js(`document.querySelector('[data-result]').textContent.replace(/\\s+/g,' ').trim()`));
// 图鉴
await t.js(`document.querySelector('[data-again]').click();true`);
await t.js(`document.querySelector('[data-codex]').click();true`);
console.log('dex fish known', await t.js(`document.querySelectorAll('.mod-cf-dexitem.is-known').length`));
await t.js(`document.querySelector('[data-tab="junk"]').click();true`);
console.log('dex junk known', await t.js(`document.querySelectorAll('.mod-cf-dexitem.is-known').length`), await t.js(`document.querySelector('.mod-cf-dexitem').textContent.replace(/\\s+/g,' ').trim().slice(0,80)`));
// 鱼竿购买
await t.js(`${H}.setCoins(0);true`); await t.js(`document.querySelector('[data-rod="neon"]').click();true`);
console.log('buy fail hint', await t.js(`document.querySelector('[data-hint]').textContent`));
await t.js(`${H}.setCoins(600);true`); await t.js(`document.querySelector('[data-rod="neon"]').click();true`);
s = await snap(); console.log('buy ok', s.rod, s.coins);
// 钓点解锁
await t.js(`${H}.setLevel(1);true`);
console.log('locked spots', await t.js(`JSON.stringify([...document.querySelectorAll('[data-spot]')].map(b=>b.disabled))`));
await t.js(`${H}.setLevel(6);true`);
console.log('unlocked spots', await t.js(`JSON.stringify([...document.querySelectorAll('[data-spot]')].map(b=>b.disabled))`));
// 音效开关
await t.js(`document.querySelector('[data-sound]').click();true`);
s = await snap(); console.log('sound off', s.soundOn, JSON.stringify(s.audio));
await t.js(`document.querySelector('[data-sound]').click();true`);
// 手机布局
for (const [w,h] of [[390,844],[320,568],[844,390]]) {
  t.setViewport(w,h,{mobile:true,touch:true,dpr:2});
  await sleep(400);
  console.log(w+'x'+h, await t.js(`(()=>{const d=document.documentElement;const c=document.querySelector('.mod-cf');const r=c.getBoundingClientRect();return JSON.stringify({scrollW:d.scrollWidth,vw:innerWidth, modLeft:+r.left.toFixed(1), modRight:+r.right.toFixed(1), canvasH:document.querySelector('.mod-cf-canvas').getBoundingClientRect().height.toFixed(1)});})()`));
}
// 清理
t.setViewport(1280,900,{mobile:false,touch:false,dpr:1});
await t.goto('game/snake', 300);
await sleep(900);
console.log('after route change hook', await t.js(`Boolean(document.querySelector('.mod-cf'))`), await t.js(`localStorage.getItem('mod-cyber-fishing-records-v1') ? 'saved' : 'missing'`));
await t.close(); process.exit(0);
