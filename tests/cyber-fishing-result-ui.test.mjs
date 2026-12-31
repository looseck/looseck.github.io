/**
 * 霓虹钓手（cyber-fishing）v5 鱼获弹窗 + 收工结算收尾回归：
 * - 鱼获弹窗：新像素金币图标统一替换旧 ◎、XP 等宽徽章、电子垃圾分类只显示一处、
 *   终端切角卡片/标签/按钮、右侧像素图保留、防误触冷却与点空白不穿透。
 * - 收工结算：独立 fixed 居中模态（不再塞在矮画布容器里滚动），
 *   2×2 终端数据槽位、像素金币得分、一行摘要、全宽薄荷主动按钮、
 *   375×667 / 390×844 / 320×844 一屏完整无内部滚动、横屏安全降级、
 *   底层滚动锁 + 底栏按钮隐藏防重影、继续钓鱼后恢复状态并移除遮罩。
 * 运行：node tests/cyber-fishing-result-ui.test.mjs
 */
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'cyber-fishing-result-ui' });
let code = 0;
const HOOK = `document.querySelector('.mod-cf')?.__cyberFishing`;
const { js, check, waitFor, sleep } = t;

async function openGame() {
  await t.goto('games', 320);
  await t.goto('game/cyber-fishing', 480);
  await waitFor(`Boolean(${HOOK})`, 8000);
  await sleep(120);
}

async function catchAndRead(rarity, fishId) {
  return js(`(() => {
    const h = ${HOOK};
    h.forceCatch(${JSON.stringify(rarity)}, ${JSON.stringify(fishId)});
    for (let i = 0; i < 20 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); }
    const s = h.snapshot();
    const r = document.querySelector('[data-result]');
    const card = r.querySelector('.mod-cf-result-card');
    const rarityEl = r.querySelector('.mod-cf-result-rarity');
    const cv = r.querySelector('[data-portrait]');
    let painted = 0;
    if (cv) {
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) painted += 1;
    }
    const cs = getComputedStyle(card);
    const tag = r.querySelector('.mod-cf-tag');
    const tagCs = tag ? getComputedStyle(tag) : null;
    const btns = [...r.querySelectorAll('.mod-cf-result-actions button')];
    const bottom = document.querySelector('.mod-cf-bottom');
    const bottomBtns = [...document.querySelectorAll('.mod-cf-bottom button')];
    const text = r.textContent.replace(/\\s+/g, ' ').trim();
    return {
      phase: s.phase, kind: s.resultKind, locked: s.resultLocked, text,
      legacySymbol: text.includes('◎'),
      junkWordCount: (text.match(/电子垃圾/g) || []).length,
      rarityText: rarityEl ? rarityEl.textContent.trim() : '',
      junkTagCount: r.querySelectorAll('.mod-cf-tag.is-junk').length,
      coinIcons: r.querySelectorAll('.mod-cf-coin-ico').length,
      xpBadges: r.querySelectorAll('.mod-cf-xpbadge').length,
      rewardChips: r.querySelectorAll('.mod-cf-reward-chip').length,
      coinChip: Boolean(r.querySelector('.mod-cf-reward-chip.is-coin .mod-cf-coin-ico')),
      xpChip: Boolean(r.querySelector('.mod-cf-reward-chip.is-xp .mod-cf-xpbadge')),
      portrait: { has: Boolean(cv), w: cv?.width || 0, h: cv?.height || 0, painted, pixelated: cv ? getComputedStyle(cv).imageRendering : '' },
      card: { radius: cs.borderRadius, clip: cs.clipPath, border: cs.borderColor, font: cs.fontFamily, bgImg: cs.backgroundImage },
      tag: tag ? { radius: tagCs.borderRadius, clip: tagCs.clipPath } : null,
      buttons: btns.map((b) => { const br = b.getBoundingClientRect(); const bs = getComputedStyle(b); return { label: b.textContent.trim(), h: Math.round(br.height), w: Math.round(br.width), radius: bs.borderRadius, clip: bs.clipPath, disabled: b.disabled }; }),
      bottom: { visibility: getComputedStyle(bottom).visibility, opacity: parseFloat(getComputedStyle(bottom).opacity), pe: getComputedStyle(bottom).pointerEvents, disabled: bottomBtns.every((b) => b.disabled) },
      shellResult: s.shellClass.includes('is-result'), bottomLocked: s.bottomLocked
    };
  })()`);
}

try {
  /* =====================================================================
     一、390×844：普通鱼 / 稀有鱼 / 电子垃圾鱼获弹窗细节
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openGame();
  const initialNoLegacy = await js(`!document.body.textContent.includes('◎')`);
  check('顶部 HUD / 竿单初始界面不再出现旧 ◎ 字符（金币全部走像素金币图标）', initialNoLegacy === true, String(initialNoLegacy));

  const catches = {};
  for (const [rarity, id] of [['common', 'wave-damsel'], ['rare', 'glow-jelly'], ['junk', 'dead-mouse']]) {
    const info = await catchAndRead(rarity, id);
    catches[rarity] = info;
    if (rarity === 'rare') await t.shot('cf-result-rare-390.png');
    if (rarity === 'junk') await t.shot('cf-result-junk-390.png');
    check(`鱼获弹窗（${rarity}）：新像素金币图标 + XP 等宽徽章替代旧 ◎，奖励为终端切角小标签，无旧符号`,
      info.phase === 'result' && info.legacySymbol === false && info.coinIcons === 1 && info.xpBadges === 1 && info.rewardChips === 2
        && info.coinChip === true && info.xpChip === true && info.text.includes('XP'),
      JSON.stringify({ kind: info.kind, coin: info.coinIcons, xp: info.xpBadges, legacy: info.legacySymbol, text: info.text.slice(0, 90) }));
    check(`鱼获弹窗（${rarity}）：右侧 128×96 像素渔获图保留（非空、像素化），再来一竿/收工按钮齐全且终态 ≥44px`,
      info.portrait.has && info.portrait.w === 128 && info.portrait.h === 96 && info.portrait.painted > 350
        && /pixelated|crisp-edges/.test(info.portrait.pixelated)
        && info.buttons.map((b) => b.label).join(',') === '再来一竿,收工'
        && info.buttons.every((b) => b.h >= 44 && b.w >= 44 && b.radius === '2px' && /polygon/.test(b.clip)),
      JSON.stringify({ portrait: info.portrait, buttons: info.buttons }));
    check(`鱼获弹窗（${rarity}）：卡片/标签/按钮均为深蓝黑终端切角细描边，底栏在弹窗期间隐藏防重影且按钮禁用`,
      info.card.radius === '2px' && /polygon/.test(info.card.clip) && /gradient/.test(info.card.bgImg)
        && info.tag && info.tag.radius === '2px' && /polygon/.test(info.tag.clip)
        && info.bottom.visibility === 'hidden' && info.bottom.opacity === 0 && info.bottom.pe === 'none'
        && info.bottom.disabled === true && info.shellResult === true && info.bottomLocked === true,
      JSON.stringify({ card: info.card, tag: info.tag, bottom: info.bottom }));
    // 冷却结束后继续下一竿
    await js(`(() => { const h = ${HOOK}; h.tick(720, 20); h.clickResult('again'); return true; })()`);
    await sleep(60);
  }
  check('电子垃圾（三击鼠标）分类标签只显示一处：稀有度标题为「电子垃圾」，不再叠第二枚同名标签',
    catches.junk.rarityText === '电子垃圾' && catches.junk.junkWordCount === 1 && catches.junk.junkTagCount === 0 && catches.junk.text.includes('三击鼠标'),
    JSON.stringify({ rarity: catches.junk.rarityText, count: catches.junk.junkWordCount, tags: catches.junk.junkTagCount, text: catches.junk.text.slice(0, 70) }));
  check('普通 / 稀有 / 电子垃圾三类弹窗都保留像素图且奖励都使用同一套像素金币 + XP 徽章',
    [catches.common, catches.rare, catches.junk].every((c) => c.portrait.painted > 350 && c.coinIcons === 1 && c.xpBadges === 1 && !c.legacySymbol));

  /* =====================================================================
     二、390×844：收工结算独立固定模态、一屏完整、冷却与底层锁定
     ===================================================================== */
  await js(`(() => { const h = ${HOOK}; h.forceCatch('common', 'wave-damsel'); for (let i = 0; i < 20 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); } h.tick(720, 20); h.clickResult('close'); return h.snapshot().resultKind; })()`);
  await sleep(120);
  const sum390Locked = await js(`(() => {
    const h = ${HOOK}; const s = h.snapshot(); const r = document.querySelector('[data-result]'); const btn = r.querySelector('[data-again]');
    const stage = document.querySelector('.mod-cf-stage');
    r.click(); r.querySelector('.mod-cf-result-card').click(); h.clickResult('again');
    const after = h.snapshot();
    return { kind: s.resultKind, phase: s.phase, locked: s.resultLocked, cd: s.resultCooldownLeft, afterKind: after.resultKind, afterPhase: after.phase, btnDisabled: btn.disabled,
      htmlLock: s.resultScrollLocked, cls: document.documentElement.classList.contains('mod-cf-result-open'), inStage: stage.contains(r),
      position: getComputedStyle(r).position, z: getComputedStyle(r).zIndex };
  })()`);
  check('收工结算作为独立 fixed 居中模态（z-index 9000，不局限在画布容器内），冷却期点遮罩/卡片空白/继续钓鱼均不穿透',
    sum390Locked.kind === 'summary' && sum390Locked.phase === 'result' && sum390Locked.locked === true && sum390Locked.cd > 0
      && sum390Locked.afterKind === 'summary' && sum390Locked.afterPhase === 'result' && sum390Locked.btnDisabled === true
      && sum390Locked.htmlLock === true && sum390Locked.cls === true && sum390Locked.position === 'fixed' && sum390Locked.z === '9000',
    JSON.stringify(sum390Locked));

  await js(`(() => { ${HOOK}.tick(720, 20); return true; })()`);
  const sum390 = await js(`(() => {
    const h = ${HOOK}; const s = h.snapshot(); const r = document.querySelector('[data-result]'); const card = r.querySelector('.mod-cf-result-card');
    const cr = card.getBoundingClientRect(); const body = r.querySelector('.mod-cf-result-body'); const act = r.querySelector('.mod-cf-result-actions'); const ar = act.getBoundingClientRect();
    const btn = r.querySelector('[data-again]'); const br = btn.getBoundingClientRect(); const bs = getComputedStyle(btn); const ccs = getComputedStyle(card);
    const slots = [...r.querySelectorAll('.mod-cf-summary-slot')].map((el) => { const rr = el.getBoundingClientRect(); const dd = el.querySelector('dd'); const dcs = getComputedStyle(dd); return { w: Math.round(rr.width), h: Math.round(rr.height), radius: getComputedStyle(el).borderRadius, clip: getComputedStyle(el).clipPath, font: dcs.fontFamily, numeric: dcs.fontVariantNumeric, size: dcs.fontSize }; });
    const text = r.textContent.replace(/\\s+/g, ' ').trim();
    const bottom = document.querySelector('.mod-cf-bottom');
    return {
      kind: s.resultKind, text, position: getComputedStyle(r).position, overlayScroll: [r.scrollHeight, r.clientHeight],
      vp: [innerWidth, innerHeight], card: { top: Math.round(cr.top), bottom: Math.round(cr.bottom), left: Math.round(cr.left), right: Math.round(cr.right), h: Math.round(cr.height), w: Math.round(cr.width) },
      cardScroll: [card.scrollHeight, card.clientHeight], bodyScroll: [body.scrollHeight, body.clientHeight],
      slots, slotCount: slots.length,
      title: r.querySelector('.mod-cf-result-name')?.textContent.trim(), kicker: r.querySelector('.mod-cf-result-rarity')?.textContent.trim(),
      coinInScore: r.querySelectorAll('.mod-cf-summary-slot.is-score .mod-cf-coin-ico').length,
      xpBadge: r.querySelectorAll('.mod-cf-result-info .mod-cf-xpbadge').length,
      tags: r.querySelectorAll('.mod-cf-summary-tag').length,
      note: r.querySelector('.mod-cf-summary-note')?.textContent.trim(),
      legacy: text.includes('◎'),
      btn: { label: btn.textContent.trim(), w: Math.round(br.width), h: Math.round(br.height), top: Math.round(br.top), bottom: Math.round(br.bottom), bgImg: bs.backgroundImage, color: bs.color, clip: bs.clipPath, radius: bs.borderRadius },
      action: { top: Math.round(ar.top), bottom: Math.round(ar.bottom), w: Math.round(ar.width) },
      cardStyle: { radius: ccs.borderRadius, clip: ccs.clipPath, border: ccs.borderColor, bg: ccs.backgroundImage, font: ccs.fontFamily },
      bottom: { visibility: getComputedStyle(bottom).visibility, opacity: parseFloat(getComputedStyle(bottom).opacity), disabled: [...document.querySelectorAll('.mod-cf-bottom button')].every((b) => b.disabled) },
      htmlLock: s.resultScrollLocked, cls: document.documentElement.classList.contains('mod-cf-result-open')
    };
  })()`);
  await t.shot('cf-summary-390x844.png');
  check('390×844 收工结算一屏完整：标题「收工结算 / 本次作钓」+ 2×2 统计 + 摘要标签 + 提示 + 全宽「继续钓鱼」，遮罩和卡片均无纵向滚动',
    sum390.kind === 'summary' && sum390.title === '本次作钓' && sum390.kicker === '收工结算'
      && sum390.text.includes('用时') && sum390.text.includes('得分') && sum390.text.includes('上鱼') && sum390.text.includes('图鉴')
      && sum390.text.includes('金币与进度已保存') && sum390.btn.label === '继续钓鱼'
      && sum390.slotCount === 4 && sum390.coinInScore === 1 && sum390.xpBadge >= 1 && sum390.tags >= 1 && sum390.legacy === false
      && sum390.overlayScroll[0] <= sum390.overlayScroll[1] + 1 && sum390.bodyScroll[0] <= sum390.bodyScroll[1] + 1 && sum390.cardScroll[0] <= sum390.cardScroll[1] + 1,
    JSON.stringify({ text: sum390.text, overlay: sum390.overlayScroll, card: sum390.cardScroll, body: sum390.bodyScroll, slots: sum390.slotCount, tags: sum390.tags }));
  check('390×844 收工结算卡片居中且整卡在视口内，主按钮全宽 ≥44px 薄荷高亮，底部三键隐藏禁用防重影',
    sum390.card.top >= 0 && sum390.card.bottom <= sum390.vp[1] && sum390.card.left >= 0 && sum390.card.right <= sum390.vp[0]
      && sum390.btn.h >= 44 && sum390.btn.w >= sum390.card.w * 0.82 && sum390.btn.bottom <= sum390.card.bottom && sum390.btn.bottom <= sum390.vp[1]
      && /gradient/.test(sum390.btn.bgImg) && /polygon/.test(sum390.btn.clip) && sum390.btn.radius === '2px'
      && sum390.bottom.visibility === 'hidden' && sum390.bottom.opacity === 0 && sum390.bottom.disabled === true,
    JSON.stringify({ card: sum390.card, btn: sum390.btn, action: sum390.action, bottom: sum390.bottom, vp: sum390.vp }));
  check('收工结算视觉为终端切角面板 + 4 个切角数据槽位 + 等宽数字，不再使用旧大圆角普通卡片',
    sum390.cardStyle.radius === '2px' && /polygon/.test(sum390.cardStyle.clip) && /gradient/.test(sum390.cardStyle.bg) && /mono/i.test(sum390.cardStyle.font)
      && sum390.slots.every((slot) => slot.radius === '0px' && /polygon/.test(slot.clip) && /mono/i.test(slot.font) && /tabular-nums/.test(slot.numeric)),
    JSON.stringify({ card: sum390.cardStyle, slots: sum390.slots }));

  // 点遮罩/卡片空白不关闭；点继续钓鱼恢复游戏、解除滚动锁
  const exit = await js(`(() => {
    const h = ${HOOK}; const r = document.querySelector('[data-result]');
    r.click();
    const still = h.snapshot().resultKind;
    r.click();
    document.querySelector('[data-result] [data-again]').click();
    const s = h.snapshot();
    return { still, phase: s.phase, resultOpen: s.resultOpen, htmlLock: s.resultScrollLocked, cls: document.documentElement.classList.contains('mod-cf-result-open'),
      bottomLocked: s.bottomLocked, bottomVis: getComputedStyle(document.querySelector('.mod-cf-bottom')).visibility, bottomPE: getComputedStyle(document.querySelector('.mod-cf-bottom')).pointerEvents,
      resultHidden: document.querySelector('[data-result]').hidden, resultHTMLEmpty: !document.querySelector('[data-result]').firstElementChild, summary: s.summary };
  })()`);
  check('收工结算点遮罩/卡片空白不关闭；继续钓鱼后回到 ready、遮罩移除、滚动锁与底栏恢复',
    exit.still === 'summary' && exit.phase === 'ready' && exit.resultOpen === false && exit.htmlLock === false && exit.cls === false
      && exit.bottomLocked === false && exit.bottomVis === 'visible' && exit.bottomPE !== 'none' && exit.resultHidden === true && exit.resultHTMLEmpty === true,
    JSON.stringify(exit));

  /* =====================================================================
     三、375×667 / 390×844 / 320×844：结算一屏无内部滚动、不裁切
     ===================================================================== */
  for (const [w, h] of [[390, 844], [375, 667], [320, 844]]) {
    await t.setViewport(w, h, { mobile: true, touch: true, dpr: 2 });
    await openGame();
    await js(`(() => { const h = ${HOOK}; h.forceCatch('rare', 'glow-jelly'); for (let i = 0; i < 20 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); } h.tick(720, 20); h.clickResult('close'); h.tick(720, 20); return true; })()`);
    await sleep(120);
    const fit = await js(`(() => {
      const r = document.querySelector('[data-result]'); const card = r.querySelector('.mod-cf-result-card'); const cr = card.getBoundingClientRect(); const body = r.querySelector('.mod-cf-result-body');
      const act = r.querySelector('.mod-cf-result-actions'); const ar = act.getBoundingClientRect(); const btn = r.querySelector('[data-again]'); const br = btn.getBoundingClientRect();
      const slots = [...r.querySelectorAll('.mod-cf-summary-slot')].map((el) => { const rr = el.getBoundingClientRect(); return { top: Math.round(rr.top), bottom: Math.round(rr.bottom), left: Math.round(rr.left), right: Math.round(rr.right) }; });
      return { vp: [innerWidth, innerHeight], card: { top: Math.round(cr.top), bottom: Math.round(cr.bottom), left: Math.round(cr.left), right: Math.round(cr.right), h: Math.round(cr.height), w: Math.round(cr.width) },
        overlayScroll: [r.scrollHeight, r.clientHeight], cardScroll: [card.scrollHeight, card.clientHeight], bodyScroll: [body.scrollHeight, body.clientHeight],
        action: { top: Math.round(ar.top), bottom: Math.round(ar.bottom) }, btn: { top: Math.round(br.top), bottom: Math.round(br.bottom), h: Math.round(br.height), w: Math.round(br.width) },
        slots, overflowX: document.documentElement.scrollWidth - innerWidth, title: r.querySelector('.mod-cf-result-name')?.textContent.trim(),
        btnLabel: btn.textContent.trim(), note: r.querySelector('.mod-cf-summary-note')?.textContent.trim(), tags: r.querySelectorAll('.mod-cf-summary-tag').length,
        style: (() => { const cs = getComputedStyle(r); return { pos: cs.position, z: cs.zIndex }; })() };
    })()`);
    if (w !== 390) await t.shot(`cf-summary-${w}x${h}.png`);
    check(`${w}×${h} 收工结算一屏完整：fixed 居中、卡片与内容区均无滚动、四项统计 2×2、底部主按钮完整可见不裁切且无横向溢出`,
      fit.style.pos === 'fixed' && fit.style.z === '9000'
        && fit.card.top >= 0 && fit.card.bottom <= fit.vp[1] && fit.card.left >= 0 && fit.card.right <= fit.vp[0]
        && fit.overlayScroll[0] <= fit.overlayScroll[1] + 1 && fit.cardScroll[0] <= fit.cardScroll[1] + 1 && fit.bodyScroll[0] <= fit.bodyScroll[1] + 1
        && fit.slots.length === 4 && fit.slots[0].top === fit.slots[1].top && fit.slots[2].top === fit.slots[3].top && fit.slots[2].top >= fit.slots[0].bottom
        && fit.slots[0].right <= fit.slots[1].left + 1
        && fit.btn.top >= fit.action.top && fit.btn.bottom <= fit.action.bottom && fit.btn.bottom <= fit.vp[1] && fit.btn.h >= 44 && fit.btn.w <= fit.card.w
        && fit.overflowX <= 0 && fit.title === '本次作钓' && fit.btnLabel === '继续钓鱼' && fit.note === '金币与进度已保存' && fit.tags >= 1,
      JSON.stringify({ card: fit.card, overlay: fit.overlayScroll, cardScroll: fit.cardScroll, body: fit.bodyScroll, btn: fit.btn, overflowX: fit.overflowX, vp: fit.vp }));
    await js(`(() => { const h = ${HOOK}; h.clickResult('again'); return h.snapshot().phase; })()`);
  }

  /* =====================================================================
     四、844×390 横屏安全降级：主按钮始终可见
     ===================================================================== */
  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await openGame();
  await js(`(() => { const h = ${HOOK}; h.forceCatch('junk', 'dead-mouse'); for (let i = 0; i < 20 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); } h.tick(720, 20); h.clickResult('close'); h.tick(720, 20); return true; })()`);
  await sleep(320);
  const land = await js(`(() => {
    const r = document.querySelector('[data-result]'); const card = r.querySelector('.mod-cf-result-card'); const cr = card.getBoundingClientRect(); const body = r.querySelector('.mod-cf-result-body');
    const btn = r.querySelector('[data-again]'); const br = btn.getBoundingClientRect(); const minH = parseFloat(getComputedStyle(btn).minHeight) || 0;
    return { vp: [innerWidth, innerHeight], card: { top: Math.round(cr.top), bottom: Math.round(cr.bottom), left: Math.round(cr.left), right: Math.round(cr.right) }, btn: { top: Math.round(br.top), bottom: Math.round(br.bottom), h: Math.round(br.height), w: Math.round(br.width), minH }, overlayScroll: [r.scrollHeight, r.clientHeight], bodyScroll: [body.scrollHeight, body.clientHeight], btnVisible: br.top >= 0 && br.bottom <= innerHeight && br.height >= 43.5 && minH >= 44 };
  })()`);
  await t.shot('cf-summary-844x390.png');
  check('844×390 横屏收工结算紧凑降级：卡片不溢出、主按钮 ≥44px 且始终在视口内可见',
    land.card.top >= 0 && land.card.bottom <= land.vp[1] && land.card.left >= 0 && land.card.right <= land.vp[0]
      && land.overlayScroll[0] <= land.overlayScroll[1] + 1 && land.bodyScroll[0] <= land.bodyScroll[1] + 1
      && land.btnVisible === true,
    JSON.stringify(land));

  /* =====================================================================
     五、收工结算打开时离开路由：滚动锁 / 模态清理无残留
     ===================================================================== */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await openGame();
  await js(`(() => { const h = ${HOOK}; h.forceCatch('common', 'wave-damsel'); for (let i = 0; i < 20 && h.snapshot().phase === 'reeling'; i += 1) { h.setSliderPos(0.5); h.press(); } h.tick(720, 20); h.clickResult('close'); return true; })()`);
  const beforeLeave = await js(`(() => ({ kind: ${HOOK}.snapshot().resultKind, htmlLock: document.documentElement.classList.contains('mod-cf-result-open') }))()`);
  await t.goto('games', 420);
  await waitFor(`!document.querySelector('.mod-cf')`, 6000);
  const afterLeave = await js(`(() => ({ hook: Boolean(document.querySelector('.mod-cf')?.__cyberFishing), result: Boolean(document.querySelector('[data-result]')), htmlLock: document.documentElement.classList.contains('mod-cf-result-open'), overflow: getComputedStyle(document.documentElement).overflow }))()`);
  check('收工结算打开时离开路由：根节点与结算弹层移除，滚动锁 class 解除且无残留 overflow',
    beforeLeave.kind === 'summary' && beforeLeave.htmlLock === true && afterLeave.hook === false && afterLeave.result === false
      && afterLeave.htmlLock === false && afterLeave.overflow !== 'hidden',
    JSON.stringify({ beforeLeave, afterLeave }));

  check('霓虹钓手鱼获弹窗 / 收工结算回归全程无控制台报错', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
} catch (error) {
  console.error(error);
  t.check('鱼获弹窗 / 收工结算测试流程完整执行', false, error?.stack || String(error));
} finally {
  code = t.finish() ? 1 : 0;
  await t.close();
}
process.exit(code);
