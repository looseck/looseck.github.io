import { launchTestSite } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-auto' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
const H = `document.querySelector('.mod-cf').__cyberFishing`;
const auto = `(() => {
  const h = ${H};
  for (let i = 0; i < 900; i++) {
    const s = h.snapshot();
    if (s.phase !== 'reeling') break;
    h.hold(s.reel.fishPos > s.reel.hookPos);
    h.tick(16);
  }
  const s = h.snapshot();
  return JSON.stringify({ phase: s.phase, kind: s.resultKind, reel: s.reel && { p: +s.reel.progress.toFixed(2), t: +s.reel.tension.toFixed(2) } });
})()`;
for (const [spot, fish] of [['harbor','neon-koi'],['reef','giga-catfish'],['abyss','quantum-sunfish'],['abyss','fatfish-ancestor']]) {
  await t.js(`(() => { const h = ${H}; h.setLevel(10); h.setSpot('${spot}'); h.forceCatch('legend','${fish}'); return true; })()`);
  console.log(spot, fish, await t.js(auto));
}
await t.close(); process.exit(0);
