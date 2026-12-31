import fs from 'node:fs';
import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-dump2' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
fs.mkdirSync('/tmp/cfshots3', { recursive: true });
const H = `document.querySelector('.mod-cf').__cyberFishing`;
const grab = async (name) => {
  const url = await t.js(`(() => { const c=[...document.querySelectorAll('canvas')].find(x=>x.closest('.mod-cf')); return c.toDataURL('image/png'); })()`);
  fs.writeFileSync('/tmp/cfshots3/' + name, Buffer.from(url.split(',')[1], 'base64'));
};
await t.js(`${H}.tick(300); true`); await grab('ready.png');
await t.js(`(() => { const h=${H}; h.forceCatch('legend','neon-arowana'); h.hold(true); h.tick(300); h.hold(false); h.tick(200); return true; })()`); await grab('reel.png');
await t.js(`(() => { const h=${H}; for (let i=0;i<900;i++){const s=h.snapshot(); if(s.phase!=='reeling')break; h.hold(s.reel.fishPos>s.reel.hookPos); h.tick(16);} h.tick(120); return true; })()`); await grab('result.png');
await t.js(`(() => { const h=${H}; h.setLevel(10); h.setSpot('abyss'); h.forceCatch('exotic','fatfish-ancestor'); h.tick(200); return true; })()`); await grab('exotic.png');
await t.close(); process.exit(0);
