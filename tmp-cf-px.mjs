import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-px' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
console.log(await t.js(`(() => {
  const c = document.querySelector('.mod-cf-canvas'); const ctx = c.getContext('2d');
  const px = (x,y) => { const d = ctx.getImageData(x,y,1,1).data; return d[0]+','+d[1]+','+d[2]; };
  return JSON.stringify({ sky: px(200,20), waterTop: px(200,120), waterMid: px(200,150), deep: px(200,205), rod: px(366,190), bottom: px(10,214), right: px(362,200) });
})()`));
console.log('view state', await t.js(`JSON.stringify(document.querySelector('.mod-cf').__cyberFishing.snapshot().view)`));
await t.close(); process.exit(0);
