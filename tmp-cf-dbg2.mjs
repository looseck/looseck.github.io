import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-dbg2' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
console.log(await t.js(`(() => {
  const c = [...document.querySelectorAll('canvas')].find(x=>x.closest('.mod-cf'));
  const ctx = c.getContext('2d');
  const before = ctx.getImageData(2,2,1,1).data[3];
  ctx.fillStyle = '#ff0000';
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, 10, 10);
  const after = ctx.getImageData(2,2,1,1).data;
  return JSON.stringify({ alphaBefore: before, after: [...after], transform: JSON.stringify(ctx.getTransform()), globalAlpha: ctx.globalAlpha });
})()`));
console.log('hooks keys', await t.js(`JSON.stringify(Object.keys(document.querySelector('.mod-cf').__cyberFishing))`));
console.log('rAF check', await t.js(`(async () => { const t0=performance.now(); let n=0; await new Promise(r=>{const tick=()=>{n++; if(performance.now()-t0<700) requestAnimationFrame(tick); else r();}; requestAnimationFrame(tick);}); return n; })()`));
await t.close(); process.exit(0);
