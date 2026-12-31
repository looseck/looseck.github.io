/**
 * 霓虹钓手图鉴卡片（v3 固定卡片 + 稀有度边框 + 像素图）回归：
 * - 320 / 375 / 390 手机宽度：两列网格、全部卡片固定 144px 等高（已解锁各稀有度 + 未解锁 ???）
 * - 卡片固定四段结构（像素图+名称+徽章 / 2 行描述 / 滑块胶囊槽 / 底部单行收集信息），内容不溢出卡片
 * - 稀有度边框色：普通灰蓝 / 稀有青蓝 / 史诗紫 / 传说金 / 赛博异变品红 / 电子垃圾灰蓝 / 未解锁虚线
 * - 已解锁 24 鱼 + 12 垃圾像素图全部非空且两两不同（复用舞台像素绘制）；未解锁为同形状剪影
 * - 图鉴内部滚动细窄滚动条 + overscroll-behavior: contain，打开时保持遮罩 / 滚动锁 / 暂停
 * 运行：node tests/cyber-fishing-dex-cards.test.mjs
 */
import { FISH, JUNK } from '../modules/games/cyber-fishing-core.js';
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'cyber-fishing-dex-cards' });
const HOOK = `document.querySelector('.mod-cf')?.__cyberFishing`;
const STORE_KEY = 'mod-cyber-fishing-records-v1';

function allRecords() {
  const dex = {};
  for (const fish of FISH) dex[fish.id] = { count: 1 + (fish.id.length % 7), bestKg: fish.kg[1], bestLen: fish.len[1] };
  for (const junk of JUNK) dex[junk.id] = { count: 2, bestKg: junk.kg, bestLen: junk.len };
  return dex;
}

async function loadState(dex) {
  const save = { v: 1, coins: 120, level: 10, xp: 0, rod: 'pixel', spot: 'harbor', soundOn: false, shakeOn: false, dex };
  await t.js(`localStorage.setItem(${JSON.stringify(STORE_KEY)}, ${JSON.stringify(JSON.stringify(save))}); true`);
  await t.goto('game/cyber-fishing', 480);
  await t.waitFor(`Boolean(${HOOK})`, 6000);
}

/** 在当前视口下打开指定页签并测量卡片几何 / 样式 / 像素图指纹 */
async function measureTab(tab) {
  return t.js(`(async () => {
    const h = ${HOOK};
    const sheetEl = document.querySelector('[data-sheet]');
    h.openCodex(true, ${JSON.stringify(tab)});
    await new Promise((r) => setTimeout(r, 420));
    const dex = sheetEl.querySelector('[data-dex]');
    const drawer = sheetEl.querySelector('.mod-cf-drawer');
    const head = sheetEl.querySelector('.mod-cf-drawer-head');
    const items = [...dex.querySelectorAll('.mod-cf-dexitem')];
    const dr = drawer.getBoundingClientRect();
    const hr = head.getBoundingClientRect();
    const rects = items.map((it) => it.getBoundingClientRect());
    const hashes = [];
    const canvasInfo = [];
    for (const c of dex.querySelectorAll('.mod-cf-dexart-canvas')) {
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let s = 2166136261;
      let nonzero = 0;
      const colors = new Set();
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 0) { nonzero += 1; colors.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); }
        s = Math.imul(s ^ d[i], 16777619) >>> 0;
        s = Math.imul(s ^ d[i + 1], 16777619) >>> 0;
        s = Math.imul(s ^ d[i + 2], 16777619) >>> 0;
      }
      const br = c.getBoundingClientRect();
      hashes.push(s);
      canvasInfo.push({
        nonzero, colors: colors.size, hash: s,
        cssW: Math.round(br.width), cssH: Math.round(br.height),
        attrW: c.width, attrH: c.height,
        rendering: getComputedStyle(c).imageRendering
      });
    }
    const cards = items.map((it, i) => {
      const r = rects[i];
      const cs = getComputedStyle(it);
      const kids = [...it.children].map((k) => {
        const kr = k.getBoundingClientRect();
        return { cls: k.className, top: Math.round(kr.top - r.top), h: Math.round(kr.height) };
      });
      const name = it.querySelector('.mod-cf-dexname');
      const badge = it.querySelector('.mod-cf-dexrarity');
      const blurb = it.querySelector('.mod-cf-dexblurb');
      const pattern = it.querySelector('.mod-cf-dexpattern');
      const meta = it.querySelector('.mod-cf-dexmeta');
      const art = it.querySelector('.mod-cf-dexart-canvas');
      return {
        known: it.classList.contains('is-known'),
        unknown: it.classList.contains('is-unknown'),
        rarity: it.dataset.rarity,
        h: Math.round(r.height * 10) / 10,
        w: Math.round(r.width * 10) / 10,
        top: Math.round(r.top),
        left: Math.round(r.left),
        borderColor: cs.borderTopColor,
        borderStyle: cs.borderTopStyle,
        borderWidth: cs.borderTopWidth,
        radius: cs.borderTopLeftRadius,
        bg: cs.backgroundColor,
        boxShadow: cs.boxShadow,
        kids,
        name: name?.textContent || '',
        badge: badge?.textContent || '',
        badgeColor: badge ? getComputedStyle(badge).color : '',
        blurbLines: blurb ? Math.round(blurb.getBoundingClientRect().height / parseFloat(getComputedStyle(blurb).lineHeight)) : 0,
        blurbClamp: blurb ? getComputedStyle(blurb).webkitLineClamp : '',
        pattern: pattern?.textContent || '',
        patternH: pattern ? Math.round(pattern.getBoundingClientRect().height) : 0,
        patternRadius: pattern ? getComputedStyle(pattern).borderTopLeftRadius : '',
        patternBorderStyle: pattern ? getComputedStyle(pattern).borderTopStyle : '',
        meta: meta ? meta.textContent.replace(/\\s+/g, ' ').trim() : '',
        metaH: meta ? Math.round(meta.getBoundingClientRect().height) : 0,
        artOk: Boolean(art),
        clippedX: r.left < dr.left - 0.5 || r.right > dr.right + 0.5,
        clippedY: [...it.children].some((k) => { const kr = k.getBoundingClientRect(); return kr.left < r.left - 0.5 || kr.right > r.right + 0.5; }),
        artInside: art ? (art.getBoundingClientRect().left >= r.left && art.getBoundingClientRect().right <= r.right) : false,
        textOverflow: name ? name.scrollHeight > name.clientHeight + 1 : false,
        blurbOverflow: blurb ? blurb.scrollHeight > blurb.clientHeight + 1 : false,
        metaOverflow: meta ? meta.scrollWidth > meta.clientWidth + 1 : false,
        patternOverflow: pattern ? pattern.scrollWidth > pattern.clientWidth + 1 : false
      };
    });
    const res = {
      w: window.innerWidth,
      count: items.length,
      cols: getComputedStyle(dex).gridTemplateColumns.split(' ').length,
      rowGap: getComputedStyle(dex).rowGap,
      overflowX: dex.scrollWidth > dex.clientWidth + 1 || cards.some((c) => c.clippedX),
      pageOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      headerOverlap: rects.some((r, i) => i === 0 && r.top < hr.bottom - 1),
      cards,
      uniqueHashes: new Set(hashes).size,
      minNonzero: Math.min(...canvasInfo.map((c) => c.nonzero)),
      minColors: Math.min(...canvasInfo.map((c) => c.colors)),
      canvasInfo,
      heightSet: [...new Set(cards.map((c) => c.h))],
      widthSet: [...new Set(cards.map((c) => c.w))],
      overscroll: getComputedStyle(dex).overscrollBehaviorY,
      overflowY: getComputedStyle(dex).overflowY,
      scrollbarWidth: getComputedStyle(dex).scrollbarWidth,
      scrollable: dex.scrollHeight > dex.clientHeight
    };
    h.openCodex(false);
    return res;
  })()`);
}

let code = 0;
const check = (name, ok, detail = '') => t.check(name, ok, detail);

try {
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('games', 300);
  await loadState(allRecords());

  const rarityColors = {
    common: 'rgb(130, 153, 180)',
    rare: 'rgb(91, 231, 255)',
    epic: 'rgb(176, 140, 255)',
    legend: 'rgb(255, 212, 121)',
    exotic: 'rgb(255, 123, 213)',
    junk: 'rgb(125, 147, 168)'
  };

  /* 1. 全解锁状态下三档手机宽度：鱼 24 张图鉴卡片 */
  for (const width of [390, 375, 320]) {
    await t.setViewport(width, 844, { mobile: true, touch: true, dpr: 2 });
    const fish = await measureTab('fish');
    check(`${width}px 鱼图鉴：24 张卡片两列排布、全部固定 144px 等高、名称不换行撑高、整行不溢出不挤压`,
      fish.count === 24 && fish.cols === 2 && fish.heightSet.length === 1 && fish.heightSet[0] === 144
        && fish.widthSet.length === 1 && fish.overflowX === false && fish.pageOverflowX === false
        && fish.headerOverlap === false && fish.cards.every((c) => !c.clippedX && !c.clippedY && c.artInside && !c.textOverflow && !c.blurbOverflow && !c.metaOverflow && !c.patternOverflow),
      JSON.stringify({ count: fish.count, cols: fish.cols, h: fish.heightSet, w: fish.widthSet, overflowX: fish.overflowX, bad: fish.cards.filter((c) => c.clippedX || c.clippedY || !c.artInside || c.textOverflow || c.blurbOverflow || c.metaOverflow || c.patternOverflow).map((c) => c.name) }));

    check(`${width}px 鱼图鉴：每张卡片四段固定分区（48 图框 / 30 两行描述 / 20 标签胶囊 / 16 底部单行）`,
      fish.cards.every((c) => c.kids.length === 4 && c.kids[0].cls.includes('mod-cf-dexitem-top') && c.kids[0].h === 48
        && c.kids[1].cls.includes('mod-cf-dexblurb') && c.kids[1].h === 30
        && c.kids[2].cls.includes('mod-cf-dexpattern') && c.kids[2].h === 20 && c.patternH === 20 && c.patternRadius === '999px'
        && c.kids[3].cls.includes('mod-cf-dexmeta') && c.kids[3].h === 16 && c.metaH === 16)
        && fish.cards.every((c) => c.blurbClamp === '2' && c.blurbLines === 2),
      JSON.stringify(fish.cards.find((c) => c.kids.length !== 4 || c.blurbLines !== 2) || null));

    check(`${width}px 鱼图鉴：每张卡片顶部 48×48 像素图清晰非空、image-rendering: pixelated、24 条鱼像素图两两不同`,
      fish.cards.every((c) => c.artOk) && fish.uniqueHashes === 24 && fish.minNonzero >= 80 && fish.minColors >= 2
        && fish.canvasInfo.every((c) => c.cssW === 48 && c.cssH === 48 && c.attrW === 48 && c.attrH === 48 && c.rendering === 'pixelated'),
      JSON.stringify({ unique: fish.uniqueHashes, minNonzero: fish.minNonzero, minColors: fish.minColors, sample: fish.canvasInfo[0] }));

    check(`${width}px 鱼图鉴：稀有度徽章文字 + 边框颜色一一对应（普通/稀有/史诗/传说/赛博异变），边框粗细与圆角一致`,
      fish.cards.every((c) => c.known && c.badge && c.badge !== '???'
        && c.borderColor === rarityColors[c.rarity] && c.borderStyle === 'solid' && c.borderWidth === '1px' && c.radius === '12px')
        && new Set(fish.cards.map((c) => c.borderColor)).size === 5
        && fish.cards.filter((c) => c.rarity === 'legend').every((c) => c.boxShadow !== 'none' && c.boxShadow.includes('inset')),
      JSON.stringify(fish.cards.filter((c) => c.borderColor !== rarityColors[c.rarity] || c.borderWidth !== '1px' || c.radius !== '12px').map((c) => [c.name, c.rarity, c.borderColor])));

    check(`${width}px 鱼图鉴：滑块标签统一胶囊样式（匀速/越滚越快/阶梯跳格/折返假动作/闪现停顿/沉重），底部收集次数 + 最大重量/尺寸单行显示`,
      fish.cards.every((c) => /^滑块：/.test(c.pattern) && c.patternRadius === '999px')
        && fish.cards.every((c) => /^×\d+\s*最大 /.test(c.meta) && c.metaH === 16),
      JSON.stringify({ patterns: [...new Set(fish.cards.map((c) => c.pattern))], sampleMeta: fish.cards[0].meta }));

    const junk = await measureTab('junk');
    check(`${width}px 电子垃圾图鉴：12 张卡片与鱼图鉴同高同结构、12 个独立像素图、统一“无滑块”胶囊槽、无溢出`,
      junk.count === 12 && junk.cols === 2 && junk.heightSet.length === 1 && junk.heightSet[0] === 144
        && junk.overflowX === false && junk.pageOverflowX === false
        && junk.uniqueHashes === 12 && junk.minNonzero >= 80 && junk.minColors >= 2
        && junk.cards.every((c) => c.known && c.rarity === 'junk' && c.borderColor === rarityColors.junk && c.borderWidth === '1px' && c.radius === '12px')
        && junk.cards.every((c) => c.badge === '电子垃圾' && c.pattern === '无滑块' && c.patternH === 20 && c.kids.length === 4)
        && junk.cards.every((c) => !c.clippedX && !c.clippedY && c.artInside && !c.textOverflow && !c.blurbOverflow && !c.metaOverflow),
      JSON.stringify({ count: junk.count, h: junk.heightSet, unique: junk.uniqueHashes, minNonzero: junk.minNonzero, sample: junk.cards[0] }));

    check(`${width}px 图鉴面板：细窄滚动条 + 内部纵向滚动 + overscroll-behavior: contain`,
      fish.overflowY === 'auto' && fish.overscroll === 'contain' && fish.scrollbarWidth === 'thin' && fish.scrollable === true,
      JSON.stringify({ overflowY: fish.overflowY, overscroll: fish.overscroll, sw: fish.scrollbarWidth, scrollable: fish.scrollable }));
  }

  /* 2. 未解锁 / 部分解锁：??? 卡片同高同结构、虚线弱化、像素剪影非空 */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  const partialDex = {};
  partialDex[FISH[0].id] = { count: 3, bestKg: 0.4, bestLen: 18 };
  partialDex[FISH.find((f) => f.rarity === 'legend').id] = { count: 2, bestKg: 90, bestLen: 200 };
  partialDex[JUNK[0].id] = { count: 1, bestKg: 0.3, bestLen: 12 };
  await loadState(partialDex);

  const mixedFish = await measureTab('fish');
  const knownFish = mixedFish.cards.filter((c) => c.known);
  const unknownFish = mixedFish.cards.filter((c) => c.unknown);
  const unknownJunk = (await measureTab('junk')).cards.filter((c) => c.unknown);

  check('部分解锁鱼图鉴：已解锁 2 张 + 未解锁 22 张全部同高 144px、同为四段结构',
    mixedFish.count === 24 && mixedFish.heightSet.length === 1 && mixedFish.heightSet[0] === 144
      && knownFish.length === 2 && unknownFish.length === 22
      && mixedFish.cards.every((c) => c.kids.length === 4 && c.kids[0].h === 48 && c.kids[1].h === 30 && c.kids[2].h === 20 && c.kids[3].h === 16),
    JSON.stringify({ h: mixedFish.heightSet, known: knownFish.length, unknown: unknownFish.length }));

  check('未解锁 ??? 卡片：暗色虚线边框、弱化背景、??? 名称与徽章、像素剪影非空、保留标签槽与底部占位',
    unknownFish.length === 22 && unknownFish.every((c) => c.borderStyle === 'dashed' && c.borderWidth === '1px' && c.radius === '12px'
      && c.name === '???' && c.badge === '???' && c.pattern === '滑块：???' && c.blurbLines === 2 && /^×0\s*待发现$/.test(c.meta))
      && unknownFish.every((c) => c.borderColor !== rarityColors.common && c.bg !== knownFish[0].bg)
      && unknownJunk.length === 11 && unknownJunk.every((c) => c.borderStyle === 'dashed' && c.name === '???' && c.badge === '???'),
    JSON.stringify({ sample: unknownFish[0], junk: unknownJunk[0] && { border: unknownJunk[0].borderStyle, name: unknownJunk[0].name } }));

  const sil = await t.js(`(() => {
    const h = ${HOOK};
    h.openCodex(true, 'fish');
    return new Promise((resolve) => setTimeout(() => {
      const dex = document.querySelector('[data-dex]');
      const unknown = [...dex.querySelectorAll('.mod-cf-dexitem.is-unknown .mod-cf-dexart-canvas')];
      const painting = unknown.map((c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let nz = 0, s = 2166136261;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 0) nz += 1;
          s = Math.imul(s ^ d[i], 16777619) >>> 0;
          s = Math.imul(s ^ d[i + 1], 16777619) >>> 0;
          s = Math.imul(s ^ d[i + 2], 16777619) >>> 0;
        }
        return { nz, s };
      });
      const knownArt = dex.querySelector('.mod-cf-dexitem.is-known .mod-cf-dexart-canvas');
      const kd = knownArt.getContext('2d').getImageData(0, 0, 48, 48).data;
      let maxAlpha = 0;
      let knownB = 0;
      for (let i = 0; i < kd.length; i += 4) { if (kd[i + 3] > maxAlpha) maxAlpha = kd[i + 3]; knownB = Math.max(knownB, kd[i + 2]); }
      h.openCodex(false);
      resolve({ count: unknown.length, unique: new Set(painting.map((p) => p.s)).size, minNz: Math.min(...painting.map((p) => p.nz)), knownAlpha: maxAlpha, knownHasBlue: knownB > 100 });
    }, 420));
  })()`);
  check('未解锁像素剪影：22 张鱼剪影全部非空且保持多种形状；已解锁卡片为彩色像素稿而非剪影',
    sil.count === 22 && sil.unique >= 15 && sil.minNz >= 60 && sil.knownAlpha === 255 && sil.knownHasBlue === true,
    JSON.stringify(sil));

  /* 3. 打开图鉴时的遮罩 / 暂停 / 滚动锁（沿用既有机制，确认新卡片结构下仍成立） */
  const overlayState = await t.js(`(async () => {
    const h = ${HOOK};
    const before = ${HOOK}.snapshot();
    h.openCodex(true, 'fish');
    await new Promise((r) => setTimeout(r, 260));
    const sheet = document.querySelector('[data-sheet]');
    const mask = sheet.querySelector('.mod-cf-mask');
    const mcs = getComputedStyle(mask);
    const res = {
      beforePhase: before.phase, paused: h.snapshot().paused,
      sheetOpen: sheet.classList.contains('is-open'),
      maskBg: mcs.backgroundColor, maskOpacity: mcs.opacity,
      scrollLocked: document.documentElement.classList.contains('mod-cf-modal-open'),
      inert: Boolean(document.querySelector('.mod-cf')?.closest('[inert]')) && Boolean(document.querySelector('footer')?.closest('[inert]')),
      dexVisible: sheet.querySelector('[data-dex]').getBoundingClientRect().height > 100
    };
    h.openCodex(false);
    return res;
  })()`);
  check('部分解锁图鉴打开状态：不透明遮罩 + 暂停游戏 + 滚动锁 + 底层 inert + 图鉴列表可见，关闭后解除',
    overlayState.sheetOpen === true && overlayState.paused === true && overlayState.scrollLocked === true
      && overlayState.inert === true && overlayState.dexVisible === true
      && /^rgb\(2, 7, 15\)$/.test(overlayState.maskBg) && Number(overlayState.maskOpacity) >= 0.99,
    JSON.stringify(overlayState));

  const closed = await t.js(`(async () => {
    const h = ${HOOK};
    const sheet = document.querySelector('[data-sheet]');
    await new Promise((r) => setTimeout(r, 320));
    return {
      sheetOpen: sheet.classList.contains('is-open'),
      ariaHidden: sheet.getAttribute('aria-hidden'),
      scrollLocked: document.documentElement.classList.contains('mod-cf-modal-open'),
      paused: h.snapshot().paused,
      pointerEvents: getComputedStyle(sheet).pointerEvents,
      visibility: getComputedStyle(sheet).visibility
    };
  })()`);
  check('图鉴关闭后：浮层不可见且 pointer-events 关闭、滚动锁解除、游戏恢复（不误触底层）',
    closed.sheetOpen === false && closed.ariaHidden === 'true' && closed.scrollLocked === false
      && closed.paused === false && closed.pointerEvents === 'none',
    JSON.stringify(closed));

  check('图鉴卡片回归全程无控制台报错', t.runtimeErrors.length === 0, t.runtimeErrors.join(' | '));
} catch (error) {
  console.error(error);
  t.check('图鉴卡片回归流程完整执行', false, error?.stack || String(error));
} finally {
  code = t.finish() ? 1 : 0;
  await t.close();
}
process.exit(code);
