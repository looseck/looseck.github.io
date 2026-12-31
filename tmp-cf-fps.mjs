import { launchTestSite, sleep } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-fps' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 200);
await sleep(800);
console.log(await t.js(`(async () => {
  let n = 0; const t0 = performance.now();
  await new Promise((res) => { const tick = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
  const plain = n;
  const c = document.querySelector('.mod-cf-canvas');
  const t1 = performance.now();
  for (let i = 0; i < 60; i++) { const ctx = c.getContext('2d'); ctx.fillRect(0,0,10,10); }
  return JSON.stringify({ rafPerSec: plain, drawMs: (performance.now()-t1)/60, visibility: document.visibilityState, canvas: [c.width, c.height] });
})()`));
await t.close(); process.exit(0);
