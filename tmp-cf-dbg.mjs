import { launchTestSite, sleep } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-dbg' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await sleep(2500);
console.log('mount html', (await t.js(`(document.querySelector('[data-module-mount]')||{}).innerHTML?.slice(0,300) || 'null'`)));
console.log('has cf', await t.js(`Boolean(document.querySelector('.mod-cf'))`));
console.log('body text', (await t.js(`document.body.textContent.replace(/\\s+/g,' ').slice(0,400)`)));
await t.close(); process.exit(0);
