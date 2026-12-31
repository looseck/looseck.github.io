import { launchTestSite, sleep } from './tests/helpers/browser.mjs';
const t = await launchTestSite({ name: 'sw2' });
t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
await t.goto('game/snake', 200);
await t.waitFor(`Boolean(document.querySelector('[data-game-switch-bar]'))`, 15000);
await sleep(600);
const read = async () => JSON.parse(await t.js(`(() => {
  const bar = document.querySelector('[data-game-switch-bar]');
  const ind = bar.querySelector('.detail-game-switch__indicator');
  const cur = bar.querySelector('.detail-game-switch__item.is-current');
  const list = bar.querySelector('.detail-game-switch__list');
  const a = ind.getBoundingClientRect();
  const b = cur ? cur.getBoundingClientRect() : { left: -1 };
  return JSON.stringify({ mode: bar.dataset.mode, indLeft: +a.left.toFixed(1), curLeft: +b.left.toFixed(1), accent: getComputedStyle(ind).borderColor, ready: ind.classList.contains('is-ready'), width: list.scrollWidth, client: list.clientWidth });
})()`));
console.log('init', await read());
await t.js(`document.querySelector('a[data-game-switch="number-merge"]').click(); true`);
for (const wait of [600, 1500, 3000]) { await sleep(wait); console.log('after +'+wait, await read()); }
await t.close(); process.exit(0);
