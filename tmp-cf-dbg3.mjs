import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-dbg3' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
console.log(await t.js(`(() => {
  const c = [...document.querySelectorAll('canvas')].find(x=>x.closest('.mod-cf'));
  const ctx = c.getContext('2d');
  const h = document.querySelector('.mod-cf').__cyberFishing;
  const read = (x,y) => [...ctx.getImageData(x,y,1,1).data].join(',');
  const before = read(200,120);
  h.tick(100);
  const after = read(200,120);
  const sky = read(200,20);
  return JSON.stringify({ before, after, sky, blankUrl: c.toDataURL().length });
})()`));
await t.close(); process.exit(0);
