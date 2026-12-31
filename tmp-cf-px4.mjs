import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-px4' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
const H = `document.querySelector('.mod-cf').__cyberFishing`;
console.log(await t.js(`(() => {
  const c = [...document.querySelectorAll('canvas')].find(x=>x.closest('.mod-cf'));
  const ctx = c.getContext('2d');
  const rd = (x,y) => [...ctx.getImageData(x,y,1,1).data].join(',');
  const h = ${H};
  h.tick(150);
  const base = [rd(200,20), rd(200,120)];
  h.setLevel(10); h.setSpot('abyss'); h.forceCatch('exotic','fatfish-ancestor'); h.tick(150);
  const after = [rd(200,20), rd(200,120), rd(160,140), rd(150,142)];
  return JSON.stringify({ base, after, view: ${H}.snapshot().view });
})()`));
await t.close(); process.exit(0);
