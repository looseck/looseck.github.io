import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-px2' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
console.log(await t.js(`(() => {
  const list = [...document.querySelectorAll('canvas')];
  const c = list.find((x)=>x.closest('.mod-cf'));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ff0000'; ctx.fillRect(5,5,10,10);
  const d = ctx.getImageData(6,6,1,1).data;
  return JSON.stringify({ count: list.length, sameCtx: ctx.canvas === c, w: c.width, h: c.height, red: [...d], dataUrlLen: c.toDataURL().length });
})()`));
await t.close(); process.exit(0);
