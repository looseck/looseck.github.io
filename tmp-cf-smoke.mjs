import { launchTestSite, sleep } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-smoke' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 200);
await sleep(900);
const hook = `document.querySelector('.mod-cf').__cyberFishing`;
console.log('snap0', await t.js(`JSON.stringify(${hook}.snapshot().phase) + ' ' + JSON.stringify(${hook}.snapshot().audio)`));
// 蓄力 700ms 后松手
await t.js(`(() => {
  const stage = document.querySelector('[data-stage]');
  const r = stage.getBoundingClientRect();
  const x = r.left + r.width/2, y = r.top + r.height/2;
  stage.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, clientX:x, clientY:y, pointerId:1}));
  return true;
})()`);
await sleep(700);
console.log('charging', await t.js(`(() => { const s = ${hook}.snapshot(); return s.phase + ' ' + document.querySelector('[data-chargefill]').style.width + ' audio:' + JSON.stringify(s.audio.plays); })()`));
await t.js(`window.dispatchEvent(new PointerEvent('pointerup', {bubbles:true, pointerId:1})); true`);
await sleep(120);
console.log('after release', await t.js(`(() => { const s = ${hook}.snapshot(); return s.phase + ' band=' + s.band; })()`));
await sleep(500);
console.log('waiting', await t.js(`(() => { const s = ${hook}.snapshot(); return s.phase + ' plays=' + JSON.stringify(s.audio.plays); })()`));
await t.js(`${hook}.forceBite(); true`);
await sleep(120);
console.log('bite', await t.js(`(() => { const s = ${hook}.snapshot(); return s.phase + ' catch=' + JSON.stringify(s.catch) + ' bubbleHidden=' + document.querySelector('[data-bubble]').hidden; })()`));
// 点按提竿
await t.js(`(() => { const stage=document.querySelector('[data-stage]'); stage.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:2,clientX:1,clientY:1})); return true; })()`);
await sleep(300);
console.log('reeling', await t.js(`(() => { const s = ${hook}.snapshot(); return s.phase + ' reel=' + JSON.stringify(s.reel) + ' limit=' + s.view.particles + '/' + s.view.particleLimit; })()`));
await sleep(2600);
console.log('after reel', await t.js(`(() => { const s = ${hook}.snapshot(); return s.phase + ' result=' + s.resultKind + ' coins=' + s.coins + ' dex=' + JSON.stringify(s.codex) + ' plays=' + JSON.stringify(s.audio.plays.slice(-4)); })()`));
console.log('result text', await t.js(`document.querySelector('[data-result]').textContent.replace(/\\s+/g,' ').trim()`));

await t.screenshot && t.screenshot();
await sleep(200);
console.log('errs', await t.js(`JSON.stringify(window.__errors||[])`));
await t.close();
process.exit(0);
