/**
 * 霓虹空当接龙（FreeCell）回归：
 * - 纯规则：52 张确定性洗牌、红黑交替叠放、合法序列、超频容量判定、安全自动收牌规则；
 * - 桌面交互：今日牌局确定性、移牌 / 撤销、空槽、自动收牌、回收位、异变超频充能、换牌确认；
 * - 存储：模式持久化、重开本牌保留牌局、每日牌局换日/刷新后仍一致；
 * - 响应式一屏：390×844、390×722、380×682、375×667、360×640、320×568、844×390 无横向溢出并尽量一屏；
 * - 减弱动效 / 静态渐变阅读、游戏切换进行中确认、离开路由清理。
 * 运行：node tests/freecell.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';
import {
  createDeck,
  canPlaceOnTableau,
  selectableStart,
  movableCapacity,
  evaluateTableauMove,
  canAutoCollect,
  hashSeed,
  localDateKey
} from '../modules/games/freecell.js';

const t = await launchTestSite({ name: 'freecell' });
let code = 1;

/* ========================================================================
   1. 纯规则单测（不依赖 DOM，可直接在 Node 中验证）
   ======================================================================== */
{
  const deckA = createDeck(12345);
  const deckB = createDeck(12345);
  const deckC = createDeck(54321);
  t.check(
    '纯规则：52 张牌唯一、四种花色各 1-13、相同种子可复现、不同种子不同',
    deckA.length === 52
      && new Set(deckA.map((card) => card.id)).size === 52
      && [0, 1, 2, 3].every((suit) => deckA.filter((card) => card.suit === suit).length === 13)
      && JSON.stringify(deckA) === JSON.stringify(deckB)
      && JSON.stringify(deckA) !== JSON.stringify(deckC),
    JSON.stringify({ len: deckA.length, unique: new Set(deckA.map((card) => card.id)).size })
  );

  const c = (suit, rank) => ({ suit, rank, id: `fc-${suit}-${rank}` });
  t.check(
    '纯规则：红黑交替且点数递减才能叠放，同色或点数不对都拒绝',
    canPlaceOnTableau(c(1, 8), c(0, 9)) === true
      && canPlaceOnTableau(c(3, 8), c(2, 9)) === true
      && canPlaceOnTableau(c(0, 8), c(0, 9)) === false
      && canPlaceOnTableau(c(1, 8), c(3, 9)) === false
      && canPlaceOnTableau(c(0, 10), c(0, 9)) === false
      && canPlaceOnTableau(c(0, 8), c(1, 8)) === false
  );

  t.check(
    '纯规则：合法序列从列底向上判定，同色断链只能选断链之后的牌',
    selectableStart([c(0, 10), c(1, 9), c(2, 8), c(2, 7), c(3, 6)]) === 3
      && selectableStart([c(0, 9), c(1, 8), c(2, 7)]) === 0
      && selectableStart([c(0, 5)]) === 0
      && selectableStart([]) === 0
  );

  t.check(
    '纯规则：可搬运容量 (空槽+1)*2^可用空列；目标空列不算缓冲',
    movableCapacity(0, 0) === 1
      && movableCapacity(4, 0) === 5
      && movableCapacity(0, 1) === 2
      && movableCapacity(2, 2) === 12
      && movableCapacity(1, 0) === 2
  );

  const run2 = [c(1, 8), c(0, 7)];
  const target9 = c(0, 9);
  t.check(
    '纯规则：经典模式超容量拒绝；异变武装且能量>0 才放行；顺序错误始终拒绝',
    evaluateTableauMove({ cards: run2, targetTop: target9, emptyFreeCells: 0, emptyColumnsExcludingDestination: 0 }).ok === false
      && evaluateTableauMove({ cards: run2, targetTop: target9, emptyFreeCells: 0, emptyColumnsExcludingDestination: 0 }).reason === 'capacity'
      && evaluateTableauMove({ cards: run2, targetTop: target9, emptyFreeCells: 0, mode: 'mutant', charge: 1, overclockArmed: true }).ok === true
      && evaluateTableauMove({ cards: run2, targetTop: target9, emptyFreeCells: 0, mode: 'mutant', charge: 1, overclockArmed: true }).overclock === true
      && evaluateTableauMove({ cards: run2, targetTop: target9, emptyFreeCells: 0, mode: 'mutant', charge: 0, overclockArmed: true }).ok === false
      && evaluateTableauMove({ cards: run2, targetTop: target9, emptyFreeCells: 1, mode: 'mutant', charge: 1, overclockArmed: true }).overclock === false
      && evaluateTableauMove({ cards: [c(0, 8), c(1, 7)], targetTop: target9, emptyFreeCells: 4, mode: 'mutant', charge: 3, overclockArmed: true }).ok === false
      && evaluateTableauMove({ cards: [c(1, 8), c(0, 7)], targetTop: null, emptyFreeCells: 1, emptyColumnsExcludingDestination: 1 }).ok === true
      && evaluateTableauMove({ cards: run2, targetTop: null, emptyFreeCells: 0, emptyColumnsExcludingDestination: 0, mode: 'mutant', charge: 1, overclockArmed: true }).ok === true
  );

  const foundations = (a, b, c2, d) => [a, b, c2, d];
  t.check(
    '纯规则：自动收牌 A、2 永远安全；3 及以上需两个反色回收位达到 rank-1',
    canAutoCollect(c(0, 1), foundations(0, 0, 0, 0)) === true
      && canAutoCollect(c(1, 2), foundations(0, 0, 0, 0)) === false
      && canAutoCollect(c(1, 2), foundations(0, 1, 0, 0)) === true
      && canAutoCollect(c(0, 3), foundations(2, 1, 0, 2)) === false
      && canAutoCollect(c(0, 3), foundations(2, 2, 0, 2)) === true
      && canAutoCollect(c(1, 3), foundations(2, 2, 2, 0)) === true
      && canAutoCollect(c(1, 3), foundations(1, 2, 2, 0)) === false
      && canAutoCollect(c(0, 4), foundations(3, 3, 0, 3)) === true
      && canAutoCollect(c(0, 4), foundations(3, 2, 0, 3)) === false
  );

  const date = new Date(2026, 11, 28);
  t.check(
    '纯规则：本地日期键为 YYYY-MM-DD，每日种子由固定前缀+日期确定',
    localDateKey(date) === '2026-12-28'
      && localDateKey(new Date(2027, 0, 5)) === '2027-01-05'
      && hashSeed('freecell-daily-v1:2026-12-28') === hashSeed('freecell-daily-v1:2026-12-28')
      && hashSeed('freecell-daily-v1:2026-12-28') !== hashSeed('freecell-daily-v1:2026-12-29')
  );
}

/* ========================================================================
   浏览器端辅助：通过真实 UI 点选移动，读取牌面状态
   ======================================================================== */
async function installHelpers() {
  await t.js(`(() => {
    window.__fc = {
      root() { return document.querySelector('.mod-freecell-root'); },
      parse(el) {
        if (!el) return null;
        const parts = el.dataset.cardId.split('-');
        return { id: el.dataset.cardId, suit: Number(parts[1]), rank: Number(parts[2]) };
      },
      board() {
        const root = this.root();
        const cols = [...root.querySelectorAll('.mod-freecell-column')].map((col) => [...col.querySelectorAll('.mod-freecell-card')].map((el) => this.parse(el)));
        const free = [...root.querySelectorAll('[data-free-slot]')].map((slot) => this.parse(slot.querySelector('.mod-freecell-card')));
        const found = [...root.querySelectorAll('[data-foundation-suit]')].map((slot) => this.parse(slot.querySelector('.mod-freecell-card')));
        const q = (sel) => root.querySelector(sel);
        return {
          cols, free, found,
          moves: Number(q('[data-moves]').textContent),
          home: q('[data-home]').textContent.trim(),
          charge: q('[data-charge]').textContent.trim(),
          best: q('[data-best]').textContent.trim(),
          hint: q('[data-hint]').textContent.trim(),
          deal: q('[data-deal-chip]').textContent.trim(),
          mode: root.dataset.mode,
          selected: root.querySelectorAll('.mod-freecell-card.is-selected').length,
          validCols: [...root.querySelectorAll('.mod-freecell-column.is-valid-target')].map((el) => Number(el.dataset.col)),
          validFree: [...root.querySelectorAll('[data-free-slot].is-valid-target')].map((el) => Number(el.dataset.freeSlot)),
          validFound: [...root.querySelectorAll('[data-foundation-suit].is-valid-target')].map((el) => Number(el.dataset.foundationSuit)),
          overclockDisabled: q('[data-action="overclock"]').disabled,
          overclockArmed: q('[data-action="overclock"]').getAttribute('aria-pressed') === 'true',
          overclockClass: q('[data-action="overclock"]').classList.contains('is-armed'),
          overclockNote: q('[data-overclock-note]').textContent.trim(),
          status: q('[data-status-text]').textContent.trim(),
          winHidden: q('[data-win]').hidden,
          dealing: q('[data-stage]').classList.contains('is-dealing'),
          dailyActive: q('[data-daily-pill]').classList.contains('is-active'),
          dailyCurrent: q('[data-daily-pill]').getAttribute('aria-current')
        };
      },
      /* 通过真实点击找到任意一个合法移动并执行，返回 {ok, from, to}。 */
      moveAny() {
        const root = this.root();
        const sources = [];
        root.querySelectorAll('.mod-freecell-column').forEach((col) => {
          const cards = col.querySelectorAll('.mod-freecell-card');
          if (cards.length) sources.push({ el: cards[cards.length - 1], label: 'col' + col.dataset.col });
        });
        root.querySelectorAll('[data-free-slot]').forEach((slot) => {
          const card = slot.querySelector('.mod-freecell-card');
          if (card) sources.push({ el: slot, label: 'free' + slot.dataset.freeSlot });
        });
        root.querySelectorAll('[data-foundation-suit]').forEach((slot) => {
          const card = slot.querySelector('.mod-freecell-card');
          if (card) sources.push({ el: slot, label: 'found' + slot.dataset.foundationSuit });
        });
        for (const source of sources) {
          source.el.click();
          if (!root.querySelector('.mod-freecell-card.is-selected')) continue;
          const colTarget = root.querySelector('.mod-freecell-column.is-valid-target');
          const freeTarget = root.querySelector('[data-free-slot].is-valid-target');
          const foundTarget = root.querySelector('[data-foundation-suit].is-valid-target');
          const target = colTarget || freeTarget || foundTarget;
          if (target) {
            const label = target.dataset.col !== undefined ? 'col' + target.dataset.col
              : target.dataset.freeSlot !== undefined ? 'free' + target.dataset.freeSlot
                : 'found' + target.dataset.foundationSuit;
            target.click();
            return { ok: true, from: source.label, to: label };
          }
          source.el.click();
          const still = root.querySelector('.mod-freecell-card.is-selected');
          if (still) still.click();
        }
        return { ok: false };
      },
      /* 把某列顶部的挡牌搬到合法位置，直到某张 A 出现在列顶；全程真实点击。 */
      exposeAce() {
        const root = this.root();
        for (let step = 0; step < 40; step += 1) {
          const b = this.board();
          const aces = [];
          b.cols.forEach((col, ci) => {
            const idx = col.findIndex((card) => card.rank === 1);
            if (idx >= 0) aces.push({ ci, blockers: col.length - 1 - idx });
          });
          if (!aces.length) return { ok: false, reason: 'no-ace' };
          aces.sort((x, y) => x.blockers - y.blockers);
          const topAce = aces.find((x) => x.blockers === 0);
          if (topAce) {
            const col = b.cols[topAce.ci];
            return { ok: true, suit: col[col.length - 1].suit, col: topAce.ci, cardId: col[col.length - 1].id, steps: step };
          }
          let progressed = false;
          for (const ace of aces) {
            const colEl = root.querySelector('.mod-freecell-column[data-col="' + ace.ci + '"]');
            const cards = colEl.querySelectorAll('.mod-freecell-card');
            if (cards.length < 2) continue;
            const top = cards[cards.length - 1];
            top.click();
            if (!root.querySelector('.mod-freecell-card.is-selected')) continue;
            const targetCols = [...root.querySelectorAll('.mod-freecell-column.is-valid-target')]
              .filter((el) => Number(el.dataset.col) !== ace.ci);
            const targetFree = root.querySelector('[data-free-slot].is-valid-target');
            const target = targetCols[0] || targetFree;
            if (target) {
              target.click();
              progressed = true;
              break;
            }
            top.click();
            const still = root.querySelector('.mod-freecell-card.is-selected');
            if (still) still.click();
          }
          if (!progressed) return { ok: false, reason: 'stuck', step };
        }
        return { ok: false, reason: 'limit' };
      },
      singleTopCol() {
        const b = this.board();
        const isRed = (suit) => suit === 1 || suit === 3;
        for (let ci = 0; ci < b.cols.length; ci += 1) {
          const col = b.cols[ci];
          if (!col.length) continue;
          if (col.length === 1) return ci;
          const last = col[col.length - 1]; const prev = col[col.length - 2];
          if (!(last.rank === prev.rank - 1 && isRed(last.suit) !== isRed(prev.suit))) return ci;
        }
        return -1;
      },
      chargeByBounce(targetMoves = 8) {
        const root = this.root();
        const b0 = this.board();
        if (b0.moves >= targetMoves) return true;
        const ci = this.singleTopCol();
        const empty = b0.free.findIndex((card) => !card);
        if (ci < 0 || empty < 0) return false;
        const top = root.querySelector('.mod-freecell-column[data-col="' + ci + '"] .mod-freecell-card:last-child');
        top.click();
        root.querySelector('[data-free-slot="' + empty + '"]').click();
        let current = empty;
        while (this.board().moves < targetMoves) {
          const next = this.board().free.findIndex((card, i) => !card && i !== current);
          if (next < 0) return false;
          root.querySelector('[data-free-slot="' + current + '"]').click();
          root.querySelector('[data-free-slot="' + next + '"]').click();
          current = next;
        }
        return true;
      }
    };
    return true;
  })()`);
}

async function openFreecell({ width = 1280, height = 900, mobile = false } = {}) {
  t.setViewport(width, height, { mobile, touch: mobile, dpr: mobile ? 2 : 1 });
  await t.goto('game/freecell', 120);
  await t.waitFor(`Boolean(document.querySelector('.mod-freecell-root .mod-freecell-column'))`, 8000);
  await t.sleep(360);
  await installHelpers();
}

async function clickAction(action, { accept = false } = {}) {
  await t.js(`(() => {
    const buttons = [...document.querySelectorAll('.mod-freecell-root [data-action="' + ${JSON.stringify(action)} + '"]')].filter((el) => el.offsetParent !== null);
    if (buttons.length) buttons[0].click();
    return buttons.length;
  })()`);
  await t.sleep(140);
  if (accept && await confirmOpen()) {
    await clickDialog('confirm');
  }
}

const confirmOpen = () => t.js(`(() => { const d = document.querySelector('.mod-freecell-root [data-confirm-dialog]'); return Boolean(d && d.open); })()`);

async function dialogInfo() {
  return t.js(`(() => {
    const d = document.querySelector('.mod-freecell-root [data-confirm-dialog]');
    if (!d) return null;
    return {
      open: d.open,
      kicker: d.querySelector('[data-dialog-kicker]').textContent.trim(),
      title: d.querySelector('[data-dialog-title]').textContent.trim(),
      copy: d.querySelector('[data-dialog-copy]').textContent.trim(),
      confirm: d.querySelector('[data-dialog-confirm]').textContent.trim(),
      cancel: d.querySelector('[data-dialog-cancel]').textContent.trim()
    };
  })()`);
}

async function clickDialog(value) {
  await t.js(`document.querySelector('.mod-freecell-root [data-confirm-dialog] button[value="${value}"]').click(); true`);
  await t.sleep(240);
}

async function clickMode(mode) {
  await t.js(`document.querySelector('.mod-freecell-root [data-mode-button="${mode}"]').click(); true`);
  await t.sleep(160);
}

const board = () => t.js(`window.__fc.board()`);

/* ========================================================================
   2. 桌面 1280：加载、今日牌局确定性、移牌 / 撤销、换牌确认、空槽
   ======================================================================== */
try {
  await openFreecell();
  await t.js(`localStorage.removeItem('mod-freecell-mode-v1'); localStorage.removeItem('mod-freecell-best'); localStorage.removeItem('mod-freecell-best-mutant'); localStorage.removeItem('mod-freecell-daily-v1'); true`);
  await openFreecell();

  const initialUi = await t.js(`(() => {
    const root = document.querySelector('.mod-freecell-root');
    const layout = root.querySelector('.mod-freecell-layout').getBoundingClientRect();
    const boardEl = root.querySelector('.mod-freecell-board').getBoundingClientRect();
    const aside = root.querySelector('.mod-freecell-aside').getBoundingClientRect();
    return {
      title: document.title,
      hasRoot: Boolean(root),
      columns: root.querySelectorAll('.mod-freecell-column').length,
      cards: root.querySelectorAll('.mod-freecell-card').length,
      freeSlots: root.querySelectorAll('[data-free-slot]').length,
      foundations: root.querySelectorAll('[data-foundation-suit]').length,
      cover: Boolean(document.querySelector('.game-card[data-game="freecell"] img, .game-card[data-game="freecell"] svg')),
      layoutW: +layout.width.toFixed(1),
      boardW: +boardEl.width.toFixed(1),
      asideW: +aside.width.toFixed(1),
      sideBySide: Math.abs(boardEl.top - aside.top) < 4 && aside.left > boardEl.right - 2,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      cardFont: getComputedStyle(root.querySelector('.mod-freecell-card')).fontFamily
    };
  })()`);
  t.check(
    '1280 桌面：路由加载 8 列 / 52 张 / 4 空槽 / 4 回收位，牌桌与 304 侧栏并排且无溢出',
    initialUi.hasRoot && initialUi.columns === 8 && initialUi.cards === 52 && initialUi.freeSlots === 4
      && initialUi.foundations === 4 && initialUi.title.includes('霓虹空当接龙')
      && initialUi.boardW >= 700 && Math.abs(initialUi.asideW - 304) <= 1 && initialUi.sideBySide && !initialUi.overflow,
    JSON.stringify(initialUi)
  );

  const cornerLayout = await t.js(`(() => {
    const columns = [...document.querySelectorAll('.mod-freecell-root .mod-freecell-column')];
    const clipped = [];
    let checked = 0;
    for (const col of columns) {
      const cards = [...col.querySelectorAll('.mod-freecell-card')];
      for (let i = 0; i < cards.length - 1; i += 1) {
        const card = cards[i];
        const next = cards[i + 1];
        const cardRect = card.getBoundingClientRect();
        const nextRect = next.getBoundingClientRect();
        const rank = card.querySelector('.mod-freecell-card-corner b').getBoundingClientRect();
        const suit = card.querySelector('.mod-freecell-card-corner i').getBoundingClientRect();
        checked += 1;
        if (Math.max(rank.bottom, suit.bottom) > nextRect.top + 0.5
          || Math.max(rank.right, suit.right) > cardRect.right - 0.5
          || Math.min(rank.top, suit.top) < cardRect.top - 0.5) {
          clipped.push({
            id: card.dataset.cardId,
            step: +(nextRect.top - cardRect.top).toFixed(1),
            cornerBottom: +(Math.max(rank.bottom, suit.bottom) - cardRect.top).toFixed(1),
            cornerRight: +(Math.max(rank.right, suit.right) - cardRect.left).toFixed(1),
            cardW: +cardRect.width.toFixed(1)
          });
        }
      }
    }
    return { checked, clipped };
  })()`);
  t.check(
    '1280 桌面：每列叠放的牌都露出完整点数与花色，牌角不越出牌宽、不被下一张牌盖住',
    cornerLayout.checked >= 40 && cornerLayout.clipped.length === 0,
    JSON.stringify(cornerLayout)
  );

  const beforeDeal = await board();
  t.check(
    '1280 桌面：进入即自动发一副可玩随机牌，初始 0 步且没有开始遮罩',
    /^#\d{6}$/.test(beforeDeal.deal) && beforeDeal.moves === 0 && beforeDeal.home === '0/52'
      && beforeDeal.status === '进行中' && beforeDeal.winHidden === true
      && beforeDeal.dailyActive === false && beforeDeal.dailyCurrent === null
      && !await t.js(`Boolean(document.querySelector('.mod-freecell-start-mask, [data-start-mask]'))`),
    JSON.stringify({ deal: beforeDeal.deal, moves: beforeDeal.moves, status: beforeDeal.status })
  );

  await clickAction('daily');
  const daily = await board();
  const browserDateKey = await t.js(`(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); })()`);
  const expectedDeck = createDeck(hashSeed(`freecell-daily-v1:${browserDateKey}`));
  const expectedCols = Array.from({ length: 8 }, (_, col) => expectedDeck.filter((_, index) => index % 8 === col).map((card) => card.id));
  const dailyCols = daily.cols.map((col) => col.map((card) => card.id));
  t.check(
    '1280 桌面：今日牌局 = 固定前缀+本地日期哈希的确定性发牌，刷新/重进一致',
    daily.deal === `#${browserDateKey}`
      && JSON.stringify(dailyCols) === JSON.stringify(expectedCols)
      && dailyCols.map((col) => col.length).join(',') === '7,7,7,7,6,6,6,6'
      && daily.moves === 0 && daily.dailyActive && daily.dailyCurrent === 'true',
    JSON.stringify({ deal: daily.deal, lens: dailyCols.map((col) => col.length) })
  );

  const beforeMove = await board();
  const move1 = await t.js(`window.__fc.moveAny()`);
  const afterMove = await board();
  t.check(
    '1280 桌面：点选合法牌后高亮目标，点击落下后步数 +1 且牌面改变',
    move1.ok && beforeMove.moves === 0 && afterMove.moves === 1
      && JSON.stringify(beforeMove.cols) !== JSON.stringify(afterMove.cols) && afterMove.selected === 0,
    JSON.stringify({ move1, moves: afterMove.moves, hint: afterMove.hint })
  );
  const move2 = await t.js(`window.__fc.moveAny()`);
  const afterMove2 = await board();
  t.check('1280 桌面：连续两步移牌步数累加到 2', move2.ok && afterMove2.moves === 2, JSON.stringify({ move2, moves: afterMove2.moves }));

  await clickAction('undo');
  const afterUndo = await board();
  const destOps = await t.js(`(() => {
    const root = document.querySelector('.mod-freecell-root');
    return {
      labels: [...root.querySelectorAll('.mod-freecell-actions .mod-freecell-button:not(.mod-freecell-button--overclock)')].map((el) => el.textContent.trim()),
      redo: root.querySelectorAll('[data-action="redo"]').length,
      restartLabel: root.querySelector('[data-action="restart"]').textContent.trim()
    };
  })()`);
  t.check(
    '1280 桌面：操作区依次为重开本牌 / 新牌局 / 撤销一步 / 自动收牌，重做按钮与功能已移除',
    JSON.stringify(destOps.labels) === JSON.stringify(['重开本牌', '新牌局', '撤销一步', '自动收牌'])
      && destOps.redo === 0 && destOps.restartLabel === '重开本牌',
    JSON.stringify(destOps)
  );
  t.check(
    '1280 桌面：撤销回退上一步，步数回到 1 且牌面与移牌后一致',
    afterUndo.moves === 1 && JSON.stringify(afterUndo.cols) === JSON.stringify(afterMove.cols)
      && afterUndo.hint.includes('撤销'),
    JSON.stringify({ undo: afterUndo.moves, hint: afterUndo.hint })
  );

  // 空槽：找列底单牌（不属于多牌序列）放进空槽，再撤销
  const beforeFree = await board();
  const freeTest = await t.js(`(() => {
    const root = document.querySelector('.mod-freecell-root');
    const ci = window.__fc.singleTopCol();
    const emptyIndex = window.__fc.board().free.findIndex((card) => !card);
    if (ci < 0 || emptyIndex < 0) return { ok: false, ci, emptyIndex };
    const col = root.querySelector('.mod-freecell-column[data-col="' + ci + '"]');
    const cards = [...col.querySelectorAll('.mod-freecell-card')];
    const top = cards[cards.length - 1];
    const cardId = top.dataset.cardId;
    top.click();
    const slot = root.querySelector('[data-free-slot="' + emptyIndex + '"]');
    const isValid = slot.classList.contains('is-valid-target');
    slot.click();
    const placed = root.querySelector('[data-free-slot="' + emptyIndex + '"] .mod-freecell-card')?.dataset.cardId || null;
    return { ok: true, ci, emptyIndex, cardId, isValid, placed };
  })()`);
  await t.sleep(120);
  const afterFree = await board();
  await clickAction('undo');
  const afterFreeUndo = await board();
  t.check(
    '1280 桌面：列底单牌可移入空槽，空槽牌可撤销回列',
    freeTest.ok && freeTest.isValid && freeTest.placed === freeTest.cardId
      && afterFree.moves === beforeFree.moves + 1
      && afterFree.free[freeTest.emptyIndex] && afterFree.free[freeTest.emptyIndex].id === freeTest.cardId
      && afterFreeUndo.moves === beforeFree.moves
      && (!afterFreeUndo.free[freeTest.emptyIndex] || afterFreeUndo.free[freeTest.emptyIndex].id !== freeTest.cardId)
      && JSON.stringify(afterFreeUndo.cols) === JSON.stringify(beforeFree.cols),
    JSON.stringify({ freeTest, before: beforeFree.moves, movesFree: afterFree.moves, movesUndo: afterFreeUndo.moves })
  );

  /* 自动收牌 UI：把挡牌搬走直到 A 在列顶，点自动收牌按钮，A 应归位 */
  await clickAction('restart', { accept: true });
  const exposeAuto = await t.js(`window.__fc.exposeAce()`);
  const beforeAuto = await board();
  await clickAction('auto');
  const afterAuto = await board();
  const autoHomeAfter = afterAuto.home;
  await clickAction('undo');
  const afterAutoUndo = await board();
  t.check(
    '1280 桌面：自动收牌只收安全牌，A 在列顶时自动归位且可撤销',
    exposeAuto.ok && afterAuto.moves > beforeAuto.moves
      && afterAuto.found[exposeAuto.suit] && afterAuto.found[exposeAuto.suit].rank >= 1
      && afterAuto.home !== beforeAuto.home
      && afterAuto.hint.includes('自动收牌') && afterAuto.hint.includes('只收不会卡死的安全牌')
      && afterAutoUndo.home === beforeAuto.home,
    JSON.stringify({ exposeAuto, before: beforeAuto.moves, after: afterAuto.moves, home: autoHomeAfter, hint: afterAuto.hint })
  );

  /* 回收位 UI：重新暴露另一张 A，点选后点回收位 */
  await clickAction('restart', { accept: true });
  const exposeFound = await t.js(`window.__fc.exposeAce()`);
  const beforeFound = await board();
  const foundSelect = await t.js(`(() => {
    const root = document.querySelector('.mod-freecell-root');
    const col = root.querySelector('.mod-freecell-column[data-col="${exposeFound.col}"]');
    const cards = col.querySelectorAll('.mod-freecell-card');
    cards[cards.length - 1].click();
    const slot = root.querySelector('[data-foundation-suit="${exposeFound.suit}"]');
    const valid = slot.classList.contains('is-valid-target');
    const selectedId = root.querySelector('.mod-freecell-card.is-selected')?.dataset.cardId || null;
    slot.click();
    return { valid, selectedId, home: root.querySelector('[data-home]').textContent.trim(), slotCard: slot.querySelector('.mod-freecell-card')?.dataset.cardId || null };
  })()`);
  await t.sleep(120);
  const afterFound = await board();
  await clickAction('undo');
  const afterFoundUndo = await board();
  const foundRedoRemoved = await t.js(`!document.querySelector('.mod-freecell-root [data-action="redo"]')`);
  t.check(
    '1280 桌面：A 可在列顶高亮回收位并点击收牌，撤销恢复回收位状态且无重做入口',
    exposeFound.ok && foundSelect.valid && foundSelect.selectedId === exposeFound.cardId
      && foundSelect.home === '1/52' && foundSelect.slotCard === exposeFound.cardId
      && afterFound.moves === beforeFound.moves + 1
      && afterFoundUndo.home === beforeFound.home && foundRedoRemoved,
    JSON.stringify({ exposeFound, before: beforeFound.moves, after: afterFound.moves, undoHome: afterFoundUndo.home, redoRemoved: foundRedoRemoved })
  );

  /* 重开本牌：保留 deal 文案与初始排列；新牌局换随机种子 */
  const dealBeforeRestart = afterFound.deal;
  await clickAction('restart', { accept: true });
  const afterRestart = await board();
  const afterNew = await t.js(`(() => { const b=[...document.querySelectorAll('.mod-freecell-root [data-action="new"]')].filter((el)=>el.offsetParent!==null)[0]; b.click(); return true; })()`);
  await t.sleep(160);
  const afterNewBoard = await board();
  t.check(
    '1280 桌面：重开本牌保持同一 deal 并清空步数，新牌局换新随机牌局',
    afterRestart.deal === dealBeforeRestart && afterRestart.moves === 0 && afterRestart.home === '0/52'
      && /^#\d{6}$/.test(afterNewBoard.deal) && afterNewBoard.deal !== afterRestart.deal
      && afterNewBoard.moves === 0 && afterNew,
    JSON.stringify({ dealBeforeRestart, afterRestart: afterRestart.deal, newDeal: afterNewBoard.deal })
  );

  /* 换牌确认：有进度时重开本牌 / 新牌局 / 今日牌局先确认，取消无副作用 */
  await t.waitFor(`!document.querySelector('.mod-freecell-root [data-stage]')?.classList.contains('is-dealing')`, 1600);
  await t.js(`window.__fc.moveAny()`);
  await t.sleep(120);
  const beforeConfirm = await board();
  await clickAction('new');
  const newDialog = await dialogInfo();
  await clickDialog('cancel');
  const afterNewCancel = await board();
  await clickAction('restart');
  const restartDialog = await dialogInfo();
  await clickDialog('cancel');
  const afterRestartCancel = await board();
  await clickAction('daily');
  const dailyDialog = await dialogInfo();
  await clickDialog('cancel');
  const afterDailyCancel = await board();
  t.check(
    '1280 桌面：有进度时点重开本牌 / 新牌局 / 今日牌局弹统一确认框，取消保留原牌面、步数与撤销记录',
    newDialog.open && newDialog.kicker === 'NEW_DEAL // CONFIRM' && newDialog.title.includes('新牌局')
      && newDialog.confirm === '放弃并开新牌局'
      && restartDialog.open && restartDialog.kicker === 'RESTART_DEAL // CONFIRM'
      && restartDialog.title.includes('重开本牌') && restartDialog.confirm === '清空并重开'
      && dailyDialog.open && dailyDialog.kicker === 'DAILY_DEAL // CONFIRM'
      && dailyDialog.title.includes('今日牌局') && dailyDialog.confirm === '放弃并载入今日牌局'
      && JSON.stringify(afterNewCancel) === JSON.stringify(beforeConfirm)
      && JSON.stringify(afterRestartCancel) === JSON.stringify(beforeConfirm)
      && JSON.stringify(afterDailyCancel) === JSON.stringify(beforeConfirm)
      && !(await confirmOpen()),
    JSON.stringify({ newDialog, restartDialog, dailyDialog, before: { deal: beforeConfirm.deal, moves: beforeConfirm.moves }, after: [afterNewCancel.moves, afterRestartCancel.moves, afterDailyCancel.moves] })
  );

  /* 确认重开本牌：清空进度保留同一副牌；0 步 / 已通关直接执行不弹确认 */
  const dealBeforeConfirmRestart = beforeConfirm.deal;
  await clickAction('restart');
  const restartConfirmDialog = await dialogInfo();
  await clickDialog('confirm');
  const afterConfirmRestart = await board();
  const directNewFromZero = await (async () => {
    await clickAction('new');
    return { open: await confirmOpen(), board: await board() };
  })();
  const directRestartFromZero = await (async () => {
    await clickAction('restart');
    return { open: await confirmOpen(), board: await board(), beforeDeal: directNewFromZero.board.deal };
  })();
  t.check(
    '1280 桌面：确认重开本牌清空进度并保留同一副牌；0 步时新牌局 / 重开本牌不弹确认',
    restartConfirmDialog.open && restartConfirmDialog.kicker === 'RESTART_DEAL // CONFIRM'
      && afterConfirmRestart.deal === dealBeforeConfirmRestart && afterConfirmRestart.moves === 0
      && afterConfirmRestart.home === '0/52'
      && directNewFromZero.open === false
      && /^#\d{6}$/.test(directNewFromZero.board.deal) && directNewFromZero.board.deal !== dealBeforeConfirmRestart
      && directRestartFromZero.open === false && directRestartFromZero.board.deal === directRestartFromZero.beforeDeal
      && directRestartFromZero.board.moves === 0,
    JSON.stringify({ dialog: restartConfirmDialog, afterRestart: { deal: afterConfirmRestart.deal, moves: afterConfirmRestart.moves }, directNew: { open: directNewFromZero.open, deal: directNewFromZero.board.deal }, directRestart: { open: directRestartFromZero.open, deal: directRestartFromZero.board.deal, moves: directRestartFromZero.board.moves } })
  );

  /* 今日牌局按钮激活态：载入后常亮；重开本牌不变；新牌局还原无描边 */
  await clickAction('daily');
  const dailyLoaded = await board();
  await t.js(`window.__fc.moveAny()`);
  await t.sleep(120);
  await clickAction('restart');
  const dailyRestartDialog = await dialogInfo();
  await clickDialog('confirm');
  const dailyAfterRestart = await board();
  await t.js(`window.__fc.moveAny()`);
  await t.sleep(120);
  await clickAction('new');
  const dailyNewDialog = await dialogInfo();
  await clickDialog('confirm');
  const dailyAfterNew = await board();
  t.check(
    '1280 桌面：载入今日牌局后按钮激活，重开本牌保持金色激活态；新牌局确认后切回随机牌局并取消激活',
    dailyLoaded.deal === `#${browserDateKey}` && dailyLoaded.dailyActive && dailyLoaded.dailyCurrent === 'true'
      && dailyRestartDialog.open && dailyAfterRestart.deal === dailyLoaded.deal && dailyAfterRestart.moves === 0
      && dailyAfterRestart.dailyActive && dailyAfterRestart.dailyCurrent === 'true'
      && dailyNewDialog.open && /^#\d{6}$/.test(dailyAfterNew.deal) && dailyAfterNew.deal !== dailyLoaded.deal
      && !dailyAfterNew.dailyActive && dailyAfterNew.dailyCurrent === null,
    JSON.stringify({ loaded: { deal: dailyLoaded.deal, active: dailyLoaded.dailyActive, current: dailyLoaded.dailyCurrent }, restart: { deal: dailyAfterRestart.deal, active: dailyAfterRestart.dailyActive, current: dailyAfterRestart.dailyCurrent }, afterNew: { deal: dailyAfterNew.deal, active: dailyAfterNew.dailyActive, current: dailyAfterNew.dailyCurrent } })
  );

  /* 对局中切换模式：先确认，取消保留当前局，确认后同副牌按异变重开并保存模式 */
  await t.js(`window.__fc.moveAny()`);
  await t.sleep(120);
  const stateBeforeMode = await board();
  await clickMode('mutant');
  const modeDialog = await dialogInfo();
  const dialogOpen = modeDialog.open;
  const stateAtDialog = await board();
  await clickDialog('cancel');
  const stateAfterCancel = await board();
  await clickMode('mutant');
  await clickDialog('confirm');
  await t.sleep(260);
  const stateAfterSwitch = await board();
  t.check(
    '1280 桌面：对局中切异变弹统一确认框，取消保留步数与牌面，确认后同一副牌重开且模式持久化',
    dialogOpen && modeDialog.kicker === 'MODE_SWITCH // CONFIRM' && modeDialog.confirm === '重开并切换'
      && stateAtDialog.mode === 'classic' && stateAfterCancel.mode === 'classic'
      && stateAfterCancel.moves === stateBeforeMode.moves && stateAfterCancel.deal === stateBeforeMode.deal
      && stateAfterSwitch.mode === 'mutant' && stateAfterSwitch.moves === 0 && stateAfterSwitch.home === '0/52'
      && stateAfterSwitch.deal === stateBeforeMode.deal
      && stateAfterSwitch.charge === '0/3'
      && await t.js(`JSON.parse(localStorage.getItem('mod-freecell-mode-v1')) === 'mutant'`),
    JSON.stringify({ dialogOpen, modeDialog, before: { mode: stateBeforeMode.mode, moves: stateBeforeMode.moves, deal: stateBeforeMode.deal }, atDialog: stateAtDialog.mode, cancel: { mode: stateAfterCancel.mode, moves: stateAfterCancel.moves, deal: stateAfterCancel.deal }, after: { mode: stateAfterSwitch.mode, moves: stateAfterSwitch.moves, home: stateAfterSwitch.home, charge: stateAfterSwitch.charge, deal: stateAfterSwitch.deal }, ls: await t.js(`localStorage.getItem('mod-freecell-mode-v1')`) })
  );

  /* 异变超频：从 0 步起 8 次有效移牌充 1 格（列顶→空槽，再在两个空槽间搬运），按钮解锁并可切换武装 */
  const chargedOk = await t.js(`window.__fc.chargeByBounce(8)`);
  const charged = await board();
  const beforeArm = await board();
  await clickAction('overclock');
  const armed = await board();
  await clickAction('overclock');
  const disarmed = await board();
  t.check(
    '1280 桌面：异变模式 8 次有效移牌充能与 1 格，超频按钮解锁、点击切换武装态',
    chargedOk && charged.moves === 8 && charged.charge === '1/3'
      && beforeArm.overclockDisabled === false
      && armed.overclockArmed === true && armed.overclockClass === true && armed.hint.includes('超频')
      && disarmed.overclockArmed === false && disarmed.overclockClass === false,
    JSON.stringify({ chargedOk, moves: charged.moves, charge: charged.charge, disarmed: { pressed: disarmed.overclockArmed, cls: disarmed.overclockClass }, armedHint: armed.hint })
  );

  /* 模式持久化 + 刷新后仍为异变 */
  await t.goto('game/freecell', 120);
  await t.waitFor(`Boolean(document.querySelector('.mod-freecell-root .mod-freecell-column'))`, 8000);
  await t.sleep(360);
  await installHelpers();
  const persisted = await board();
  const persistedPressed = await t.js(`document.querySelector('.mod-freecell-root [data-mode-button="mutant"]').getAttribute('aria-pressed')`);
  t.check(
    '刷新后：异变模式从 localStorage 恢复，新牌局步数 0、能量 0/3',
    persisted.mode === 'mutant' && persistedPressed === 'true' && persisted.moves === 0 && persisted.charge === '0/3',
    JSON.stringify({ mode: persisted.mode, pressed: persistedPressed, charge: persisted.charge })
  );

  /* 静态渐变背景：牌桌 / 纸牌 / 按钮 / 模式指示块保持普通模式原样 */
  await t.sleep(140);
  const readFreecellLook = `(() => {
    const root = document.querySelector('.mod-freecell-root');
    const btn = root.querySelector('[data-action="overclock"]');
    const ind = root.querySelector('[data-mode-indicator]');
    const board = root.querySelector('.mod-freecell-board');
    const card = root.querySelector('.mod-freecell-card');
    const bcs = getComputedStyle(btn); const ics = getComputedStyle(ind);
    const bs = getComputedStyle(board); const cs = getComputedStyle(card);
    return {
      btnBg: bcs.backgroundImage, btnColor: bcs.color, btnBorder: bcs.borderColor, indBg: ics.backgroundColor, indImage: ics.backgroundImage, indShadow: ics.boxShadow,
      boardBg: bs.backgroundColor, boardBorder: bs.borderTopColor, cardBg: cs.backgroundColor, cardBorder: cs.borderTopColor
    };
  })()`;
  const normalFreecell = await t.js(readFreecellLook);
  await t.js(`document.documentElement.dataset.contrast = 'high'; true`);
  await t.sleep(460);
  const highContrast = await t.js(readFreecellLook);
  t.check(
    '静态渐变背景：空当接龙牌桌、纸牌、超频按钮与模式指示块配色保持普通模式原样',
    JSON.stringify(highContrast) === JSON.stringify(normalFreecell),
    JSON.stringify({ normalFreecell, highContrast })
  );
  await t.js(`delete document.documentElement.dataset.contrast; true`);
  await t.js(`delete document.documentElement.dataset.contrast; true`);

  /* 游戏切换进行中确认 + 清理 */
  const guardMove = await t.js(`window.__fc.moveAny()`);
  await t.js(`document.querySelector('a[data-game-switch="number-merge"]').click(); true`);
  await t.sleep(180);
  const guard = await t.js(`({
    open: document.querySelector('#game-switch-confirm').open,
    hash: location.hash,
    target: document.querySelector('[data-game-confirm-target]')?.textContent.trim()
  })`);
  await t.js(`document.querySelector('[data-game-confirm-cancel]').click(); true`);
  await t.sleep(180);
  const guardAfterCancel = await t.js(`({ open: document.querySelector('#game-switch-confirm').open, hash: location.hash, roots: document.querySelectorAll('.mod-freecell-root').length })`);
  t.check(
    '进行中切换游戏：先弹确认框且路由未变，取消后继续当前空当接龙',
    guardMove.ok && guard.open && guard.hash === '#game/freecell' && guardAfterCancel.open === false
      && guardAfterCancel.hash === '#game/freecell' && guardAfterCancel.roots === 1,
    JSON.stringify({ guardMove, guard, guardAfterCancel })
  );

  /* ======================================================================
     3. 响应式一屏矩阵（异变模式最占高度）
     ====================================================================== */
  const viewports = [
    [390, 844],
    [390, 722],
    [380, 682],
    [375, 667],
    [360, 640],
    [320, 568],
    [844, 390]
  ];
  for (const [w, h] of viewports) {
    const landscape = w > h;
    await openFreecell({ width: w, height: h, mobile: true });
    // 等 alignBoard 自动对齐 + 发牌动画
    await t.sleep(420);
    const metrics = await t.js(`(() => {
      const root = document.querySelector('.mod-freecell-root');
      const rect = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
      const header = document.querySelector('.site-header');
      const board = root.querySelector('.mod-freecell-board');
      const aside = root.querySelector('.mod-freecell-aside');
      const layout = root.querySelector('.mod-freecell-layout');
      const cols = [...root.querySelectorAll('.mod-freecell-column')].map((el) => rect(el));
      const actionEls = [...root.querySelectorAll('.mod-freecell-actions .mod-freecell-button:not(.mod-freecell-button--overclock)')];
      const actions = actionEls.map((el) => rect(el));
      const overclock = rect(root.querySelector('[data-action="overclock"]'));
      const stage = rect(root.querySelector('[data-stage]'));
      const dailyPanel = root.querySelector('.mod-freecell-panel--daily');
      const dailyPillEl = root.querySelector('[data-daily-pill]');
      const chargeEl = root.querySelector('[data-charge-meter]');
      const b = rect(board); const a = rect(aside); const l = rect(layout); const hd = rect(header);
      return {
        headerBottom: hd.bottom,
        board: b, aside: a, layout: l, stage,
        bottom: Math.max(b.bottom, a.bottom),
        colsCount: cols.length,
        colMinW: Math.min(...cols.map((c) => c.width)),
        colSpread: Math.max(...cols.map((c) => c.right)) - Math.min(...cols.map((c) => c.left)),
        boardInnerW: stage.width,
        cardCount: root.querySelectorAll('.mod-freecell-card').length,
        actions,
        actionLabels: actionEls.map((el) => el.textContent.trim()),
        overclock,
        dailyDisplay: getComputedStyle(dailyPanel).display,
        dailyPill: rect(dailyPillEl),
        dailyPillDisplay: getComputedStyle(dailyPillEl).display,
        modeSwitch: rect(root.querySelector('[data-mode-switch]')),
        charge: rect(chargeEl),
        actionOverflow: actions.some((x) => x.left < -0.5 || x.right > innerWidth + 0.5)
          || rect(dailyPillEl).right > innerWidth + 0.5 || rect(dailyPillEl).left < -0.5,
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        rootOverflow: root.scrollWidth > root.clientWidth + 1,
        allCornersVisible: [...root.querySelectorAll('.mod-freecell-column')].every((col) => {
          const cards = [...col.querySelectorAll('.mod-freecell-card')];
          return cards.every((card, index) => {
            if (index === cards.length - 1) return true;
            const cardRect = card.getBoundingClientRect();
            const nextRect = cards[index + 1].getBoundingClientRect();
            const corner = card.querySelector('.mod-freecell-card-corner').getBoundingClientRect();
            return corner.bottom <= nextRect.top + 0.5 && corner.right <= cardRect.right - 0.5;
          });
        }),
        vw: innerWidth, vh: innerHeight,
        mode: root.dataset.mode
      };
    })()`);
    const fits = metrics.bottom <= h + 0.5
      && metrics.board.top >= metrics.headerBottom - 0.5
      && metrics.board.top <= metrics.headerBottom + 14;
    const noOverflow = !metrics.overflow && !metrics.rootOverflow && !metrics.actionOverflow
      && metrics.colMinW >= 24 && metrics.colSpread <= metrics.boardInnerW + 1;
    t.check(
      `${w}×${h} ${landscape ? '横屏' : '竖屏'}：8 列 / 52 张完整，牌桌贴齐吸顶导航下方，牌桌 + 控制区一屏内且无横向溢出`,
      fits && noOverflow && metrics.colsCount === 8 && metrics.cardCount === 52 && metrics.allCornersVisible,
      JSON.stringify({ headerBottom: metrics.headerBottom, boardTop: metrics.board.top, boardBottom: metrics.board.bottom, asideBottom: metrics.aside.bottom, bottom: metrics.bottom, vh: h, colMinW: metrics.colMinW, boardInnerW: metrics.boardInnerW, overflow: metrics.overflow, rootOverflow: metrics.rootOverflow, allCornersVisible: metrics.allCornersVisible })
    );
    if (!landscape) {
      const actionH = Math.min(...metrics.actions.map((x) => x.height));
      const overH = metrics.overclock.height;
      t.check(
        `${w}×${h} 竖屏：四个操作按钮高 ≥44px、顺序为重开本牌 / 新牌局 / 撤销 / 自动收牌，模式栏右侧今日牌局胶囊同高且不重叠`,
        metrics.actions.length === 4 && actionH >= 43.5 && overH >= 41.5
          && metrics.overclock.left >= -0.5 && metrics.overclock.right <= w + 0.5
          && JSON.stringify(metrics.actionLabels) === JSON.stringify(['重开本牌', '新牌局', '撤销一步', '自动收牌'])
          && metrics.dailyDisplay === 'none' && metrics.dailyPillDisplay !== 'none'
          && metrics.dailyPill.height >= 41.5
          && metrics.dailyPill.left >= metrics.modeSwitch.right - 0.5
          && metrics.dailyPill.right <= metrics.charge.left + 0.5,
        JSON.stringify({ actionH, overH, actions: metrics.actions.map((x) => [Math.round(x.width), Math.round(x.height)]), actionLabels: metrics.actionLabels, dailyDisplay: metrics.dailyDisplay, dailyPill: metrics.dailyPill, modeSwitchRight: metrics.modeSwitch.right, chargeLeft: metrics.charge.left })
      );
    } else {
      const sideBySide = Math.abs(metrics.board.top - metrics.aside.top) < 6 && metrics.aside.left > metrics.board.right - 2;
      t.check(
        '844×390 横屏：牌桌与侧栏左右并排、今日牌局胶囊可见且无横向溢出、底边在视口内',
        sideBySide && metrics.aside.right <= w + 0.5 && metrics.bottom <= h + 0.5
          && metrics.dailyPillDisplay !== 'none' && metrics.dailyPill.height >= 21
          && metrics.dailyPill.right <= metrics.aside.right + 0.5
          && JSON.stringify(metrics.actionLabels) === JSON.stringify(['重开本牌', '新牌局', '撤销一步', '自动收牌']),
        JSON.stringify({ board: metrics.board, aside: metrics.aside, overflow: metrics.overflow, dailyPill: metrics.dailyPill, asideRight: metrics.aside.right, labels: metrics.actionLabels })
      );
    }
    if (w === 390 && h === 844) {
      const beforeDaily = await board();
      await clickAction('daily');
      const afterDaily = await board();
      await clickAction('restart');
      const afterDailyRestart = await board();
      const noLegacyLinks = await t.js(`!document.querySelector('.mod-freecell-root .mod-freecell-panel-links')`);
      t.check(
        '390×844：今日牌局胶囊默认无激活描边，点击载入后保持金色激活态，重开本牌后仍保持',
        beforeDaily.dailyActive === false && afterDaily.dailyActive === true && afterDaily.dailyCurrent === 'true'
          && afterDaily.deal === `#${browserDateKey}`
          && afterDailyRestart.deal === afterDaily.deal && afterDailyRestart.moves === 0
          && afterDailyRestart.dailyActive === true && afterDailyRestart.dailyCurrent === 'true'
          && noLegacyLinks,
        JSON.stringify({ before: { active: beforeDaily.dailyActive, current: beforeDaily.dailyCurrent }, after: { deal: afterDaily.deal, active: afterDaily.dailyActive, current: afterDaily.dailyCurrent }, restart: { deal: afterDailyRestart.deal, active: afterDailyRestart.dailyActive, current: afterDailyRestart.dailyCurrent }, noLegacyLinks })
      );
    }
  }

  /* 320×568 操作按钮单行四列（一屏适配的紧凑布局） */
  await openFreecell({ width: 320, height: 568, mobile: true });
  await t.sleep(420);
  const actions320 = await t.js(`(() => [...document.querySelectorAll('.mod-freecell-root .mod-freecell-actions .mod-freecell-button:not(.mod-freecell-button--overclock)')].map((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }))()`);
  t.check(
    '320×568：四个操作按钮收成同一行四列、高 44px，超频按钮独占整行',
    actions320.length === 4 && new Set(actions320.map((x) => x.top)).size === 1
      && actions320.every((x) => x.h >= 44 && x.w >= 60),
    JSON.stringify(actions320)
  );

  /* ======================================================================
     4. 减弱动效：发牌动画关闭、移牌不抛 WAAPI 补间
     ====================================================================== */
  t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(true);
  await t.goto('game/freecell', 120);
  await t.waitFor(`Boolean(document.querySelector('.mod-freecell-root .mod-freecell-column'))`, 8000);
  await t.sleep(260);
  await installHelpers();
  const reducedBefore = await t.js(`(() => {
    const col = document.querySelector('.mod-freecell-root .mod-freecell-column');
    return { animationName: getComputedStyle(col).animationName, animations: document.getAnimations().length };
  })()`);
  await t.js(`window.__fc.moveAny()`);
  const reducedAfter = await t.js(`(() => {
    const root = document.querySelector('.mod-freecell-root');
    const long = root.getAnimations({ subtree: true }).filter((anim) => {
      const timing = anim.effect && anim.effect.getTiming ? anim.effect.getTiming() : {};
      return typeof timing.duration === 'number' && timing.duration > 50;
    });
    return {
      cardAnimations: [...root.querySelectorAll('.mod-freecell-card')].reduce((n, el) => n + el.getAnimations().length, 0),
      longAnimations: long.map((anim) => anim.animationName || anim.transitionProperty || 'animation')
    };
  })()`);
  t.check(
    '减弱动效：发牌列动画为 none，移牌后不创建卡片 FLIP 动画，也没有 >50ms 的动画/过渡',
    reducedBefore.animationName === 'none' && reducedAfter.cardAnimations === 0 && reducedAfter.longAnimations.length === 0,
    JSON.stringify({ reducedBefore, reducedAfter })
  );
  await t.setReducedMotion(false);

  /* 离开路由后没有残留 freecell 清理定时器 / 节点 / 弹窗 */
  await t.js(`location.hash = '#about'; true`);
  await t.sleep(520);
  const cleaned = await t.js(`({
    roots: document.querySelectorAll('.mod-freecell-root').length,
    dialogs: document.querySelectorAll('.mod-freecell-root [data-confirm-dialog]').length,
    hash: location.hash
  })`);
  t.check('离开路由：空当接龙节点与确认弹窗清理干净', cleaned.roots === 0 && cleaned.dialogs === 0 && cleaned.hash === '#about', JSON.stringify(cleaned));

  t.check('没有控制台 / 运行时错误', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = t.finish();
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish();
} finally {
  await t.close();
}
process.exit(code ? 1 : 0);