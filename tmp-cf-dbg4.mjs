import fs from 'node:fs';
import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-dbg4' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
const H = `document.querySelector('.mod-cf').__cyberFishing`;
await t.js(`(() => { const h=${H}; h.forceCatch('legend','neon-arowana'); h.hold(true); h.tick(400); h.hold(false); h.tick(120); return true; })()`);
console.log(await t.js(`(() => { const h=${H}; const s=h.snapshot(); return JSON.stringify({phase:s.phase, reel:s.reel, catch:s.catch, metersHidden:document.querySelector('[data-meters]').hidden, resultHidden:document.querySelector('[data-result]').hidden}); })()`));
console.log(await t.js(`(() => {
  const c = [...document.querySelectorAll('canvas')].find(x=>x.closest('.mod-cf'));
  const ctx = c.getContext('2d');
  const rd = (x,y) => [...ctx.getImageData(x,y,1,1).data].join(',');
  const s = document.querySelector('.mod-cf').__cyberFishing.snapshot();
  const fx = Math.round(60 + s.reel.fishPos*250), fy = 142;
  return JSON.stringify({ fx, fy, at: rd(fx,fy), near: rd(fx+3,fy-2), metersRect: JSON.stringify(document.querySelector('[data-meters]').getBoundingClientRect().toJSON()) });
})()`));
await t.close(); process.exit(0);
