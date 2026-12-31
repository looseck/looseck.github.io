import { launchTestSite, sleep } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'cf-junk' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/cyber-fishing', 300);
await t.waitFor(`Boolean(document.querySelector('.mod-cf')?.__cyberFishing)`, 20000);
const H = `document.querySelector('.mod-cf').__cyberFishing`;
const cycle = async (n, holdMs, relMs) => {
  for (let i = 0; i < n; i++) {
    const phase = await t.js(`(() => {
      const h=${H}; h.hold(true); h.tick(${holdMs}); h.hold(false); h.tick(${relMs});
      return h.snapshot().phase + ' p=' + (h.snapshot().reel? h.snapshot().reel.progress.toFixed(2):'-') + ' t=' + (h.snapshot().reel?h.snapshot().reel.tension.toFixed(2):'-');
    })()`);
    if (phase.startsWith('result')) return phase;
  }
  return 'still reeling';
};
await t.js(`${H}.forceCatch('junk','expired-token');true`);
console.log('junk cycles', await cycle(14, 200, 200));
console.log('junk result', await t.js(`(()=>{const s=${H}.snapshot();return JSON.stringify({phase:s.phase,kind:s.resultKind,junkFound:s.codex.junkFound,coins:s.coins})})()`));
console.log('text', await t.js(`document.querySelector('[data-result]').textContent.replace(/\\s+/g,' ').trim()`));
// 传说鱼收线（需要操作，验证不会一按就断）
await t.js(`document.querySelector('[data-again]').click();true`);
await t.js(`${H}.forceCatch('legend','neon-arowana');true`);
console.log('legend cycles', await cycle(20, 180, 260));
console.log('legend result', await t.js(`(()=>{const s=${H}.snapshot();return JSON.stringify({phase:s.phase,kind:s.resultKind,audio:{voices:s.audio.voices,plays:s.audio.plays.length}})})()`));
console.log('voice leak', await t.js(`(()=>{const s=${H}.snapshot().audio;return JSON.stringify(s.voices)})()`));
await sleep(1500);
console.log('voices later', await t.js(`${H}.snapshot().audio.voices`));
await t.close(); process.exit(0);
