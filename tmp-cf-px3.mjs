import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-px3' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
console.log(await t.js(`(() => {
  const c = [...document.querySelectorAll('canvas')].find(x=>x.closest('.mod-cf'));
  const ctx = c.getContext('2d');
  document.querySelector('.mod-cf').__cyberFishing.tick(120);
  const rd = (x,y) => [...ctx.getImageData(x,y,1,1).data].join(',');
  const rows = {};
  for (const y of [100,110,120,130,140,150,160,170,180,190,200,210,215]) rows[y] = rd(200,y);
  const rod = {};
  for (const [x,y] of [[372,200],[366,190],[360,175],[356,168]]) rod[x+','+y] = rd(x,y);
  return JSON.stringify({ rows, rod });
})()`));
await t.close(); process.exit(0);
