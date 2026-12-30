/**
 * 微光花园（#tool/garden）回归：
 * 1. 纯函数：种植区、高度 / 弯曲夹取、生长缓动、开花门控、点击范围与容量；
 * 2. 桌面端真实点击种花、自动生长与逐圈开花；
 * 3. 按住上下拖动调高 / 压低、左右拖动弯曲，松手保持目标；
 * 4. 双击三连种、长按 600ms 超级绽放、移动超过阈值不触发；
 * 5. 多指只响应第一根、超过容量最老淡出、清空花园；
 * 6. 减弱动效瞬态落位、静态渐变背景不改表面；
 * 7. 手机竖屏 390/380/375/360/320 与横屏 844×390 自动对齐并一屏完整，无横向溢出；
 * 8. 离开路由清理调试钩子且全程无控制台异常。
 * 运行：node tests/garden.test.mjs --chrome <path>
 */
import * as garden from '../modules/tools/garden.js';
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'garden' });
let code = 1;

try {
  const { js, sleep, waitFor, check } = t;

  /* ---------------------------------------------------------------------
     Pure helpers
     --------------------------------------------------------------------- */
  check('纯函数：computeMaxHeight 限制在 120 与舞台 62% / 顶部安全区 88px 之间',
    garden.computeMaxHeight(500, 450) === 310
      && garden.computeMaxHeight(300, 170) === 120
      && Math.abs(garden.computeMaxHeight(800, 780) - 496) < 0.01,
    JSON.stringify([garden.computeMaxHeight(500, 450), garden.computeMaxHeight(300, 170), garden.computeMaxHeight(800, 780)]));

  check('纯函数：种植区仅限舞台 78%–底部 36px 的下方土地，离左右边缘 20px',
    !garden.isPlantablePoint(400, 200, 800, 500)
      && !garden.isPlantablePoint(400, 380, 800, 500)
      && !garden.isPlantablePoint(400, 480, 800, 500)
      && !garden.isPlantablePoint(10, 430, 800, 500)
      && garden.isPlantablePoint(400, 400, 800, 500)
      && garden.isPlantablePoint(400, 450, 800, 500),
    'plant zone');

  const maxBend = Math.tan((20 * Math.PI) / 180) / 1.1;
  const drag = garden.computeDragTarget({ pointerX: 700, pointerY: 100, rootX: 400, rootY: 460, maxHeight: 400, stageW: 800 });
  const dragLow = garden.computeDragTarget({ pointerX: 405, pointerY: 900, rootX: 400, rootY: 460, maxHeight: 400, stageW: 800 });
  const dragEdge = garden.computeDragTarget({ pointerX: 780, pointerY: 260, rootX: 740, rootY: 460, maxHeight: 400, stageW: 800 });
  const dragShort = garden.computeDragTarget({ pointerX: 760, pointerY: 434, rootX: 400, rootY: 460, maxHeight: 400, stageW: 800 });
  check('纯函数：拖动高度夹取 26–max，整根花茎切线限制在 20° 内且不越出舞台',
    drag.height === 360 && Math.abs(drag.bend - maxBend) < 0.001
      && Math.abs(Math.atan(drag.bend * 1.1) * 180 / Math.PI - 20) < 0.01
      && Math.atan(drag.bend) * 180 / Math.PI < 20
      && dragLow.height === 26
      && dragEdge.bend <= (800 - 20 - 740) / 200 + 0.0001
      && dragShort.height === 26 && dragShort.bend <= maxBend + 0.0001,
    JSON.stringify({ drag, dragLow, dragEdge, dragShort }));

  check('纯函数：花茎横移按当前高度计算，根部切线不超过 20°',
    Math.abs(garden.getBendOffset(maxBend, 200, 400, 800) - maxBend * 200) < 0.001
      && Math.abs(garden.getBendOffset(maxBend, 400, 400, 800) - maxBend * 400) < 0.001
      && Math.abs(garden.getBendOffset(0.55, 200, 400, 800) - maxBend * 200) < 0.001
      && Math.atan((garden.getBendOffset(0.55, 200, 400, 800) / 200) * 1.1) * 180 / Math.PI <= 20.01,
    'bend offset');

  check('纯函数：approach 逐步靠近且受最大速度限制',
    garden.approach(0, 100, 0.1, 6, 20) === 2
      && Math.abs(garden.approach(0, 100, 1, 6, 1000) - (100 * (1 - Math.exp(-6)))) < 0.001
      && garden.approach(100, 100, 0.1, 6, 20) === 100,
    'approach');

  check('纯函数：开花门控要求进度 >0.85 且高度 >34% 最大高度',
    !garden.canBloom(0.84, 300, 400)
      && !garden.canBloom(0.95, 130, 400)
      && garden.canBloom(0.86, 140, 400)
      && garden.stepBloom(0, 0.5, false) === 0
      && Math.abs(garden.stepBloom(0, 0.5, true) - 0.5 / 1.15) < 0.001
      && garden.stepBloom(0.95, 1, true) === 1,
    'bloom gate');

  check('纯函数：easeOutBack 从 0 过冲回到 1',
    Math.abs(garden.easeOutBack(0)) < 1e-9
      && Math.abs(garden.easeOutBack(1) - 1) < 0.0001
      && garden.easeOutBack(0.7) > 1
      && garden.smoothstep(0, 1, 0) === 0 && garden.smoothstep(0, 1, 1) === 1,
    JSON.stringify([garden.easeOutBack(0), garden.easeOutBack(0.7), garden.easeOutBack(1)]));

  const planRng = garden.makeRng(42);
  const planLimits = { min: -maxBend, max: maxBend };
  const plans = Array.from({ length: 40 }, () => garden.randomClickPlan(400, planLimits, planRng, false));
  const clusterPlans = Array.from({ length: 40 }, () => garden.randomClickPlan(400, planLimits, planRng, true));
  check('纯函数：单击目标 58%–80%、双击三连种目标 44%–56% 且弯曲受限',
    plans.every((p) => p.height >= 400 * 0.58 - 0.001 && p.height <= 400 * 0.80 + 0.001 && Math.abs(p.bend) <= 0.14 + 0.001)
      && clusterPlans.every((p) => p.height >= 400 * 0.44 - 0.001 && p.height <= 400 * 0.56 + 0.001 && Math.abs(p.bend) <= 0.11 + 0.001),
    JSON.stringify({ first: plans[0], cluster: clusterPlans[0] }));

  check('纯函数：花朵容量桌面 18、手机 13',
    garden.flowerCapacityFor(1280) === 18 && garden.flowerCapacityFor(390) === 13 && garden.flowerCapacityFor(681) === 18,
    JSON.stringify([garden.flowerCapacityFor(1280), garden.flowerCapacityFor(390), garden.flowerCapacityFor(681)]));

  /* ---------------------------------------------------------------------
     Desktop interactions
     --------------------------------------------------------------------- */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tools', 500);
  await waitFor(`document.querySelectorAll('#tool-list .module-card').length === 6`, 6000);
  const toolCard = await js(`(() => {
    const card = [...document.querySelectorAll('#tool-list .module-card')].find((item) => item.querySelector('a[href="#tool/garden"]'));
    if (!card) return null;
    return {
      title: card.querySelector('.module-card__title')?.textContent || '',
      href: card.querySelector('a[href="#tool/garden"]')?.getAttribute('href') || '',
      accent: card.style.getPropertyValue('--accent').trim(),
      index: card.querySelector('.module-card__index')?.textContent || '',
      cover: card.querySelector('.module-card__img')?.getAttribute('src') || ''
    };
  })()`);
  check('工具箱第五张「微光花园」卡片（路由、强调色与封面正确，后续新增工具顺延）',
    toolCard && toolCard.title === '微光花园' && toolCard.href === '#tool/garden'
      && toolCard.accent === '#7dffe0' && toolCard.index === 'TOOL_05'
      && toolCard.cover === 'assets/covers/garden.svg',
    JSON.stringify(toolCard));

  await t.goto('tool/garden', 750);
  await waitFor(`Boolean(document.querySelector('.mod-garden-root')?.__garden) && document.querySelector('.mod-garden-canvas')?.width > 0`, 8000);
  await sleep(280);

  const mount = await js(`(() => {
    const root = document.querySelector('.mod-garden-root');
    const canvas = root.querySelector('.mod-garden-canvas');
    const rect = root.getBoundingClientRect();
    const cRect = canvas.getBoundingClientRect();
    return {
      hash: location.hash,
      title: document.querySelector('#tool-detail-title')?.getAttribute('aria-label') || document.querySelector('#tool-detail-title')?.textContent?.trim() || '',
      kicker: root.querySelector('.mod-garden-kicker')?.textContent.trim() || '',
      rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height, bottom: rect.bottom },
      content: { w: root.clientWidth, h: root.clientHeight },
      canvasCss: { w: cRect.width, h: cRect.height },
      canvasBacking: { w: canvas.width, h: canvas.height },
      countText: root.querySelector('[data-garden-count]')?.textContent || '',
      scrollW: document.documentElement.scrollWidth,
      innerW: innerWidth,
      snapshot: root.__garden.snapshot()
    };
  })()`);
  check('桌面挂载：第四工具栏进入详情、舞台尺寸与画布缓冲正确、初始无花',
    mount.hash === '#tool/garden' && mount.title === '微光花园' && mount.kicker === 'GLOW_GARDEN.EXE'
      && mount.rect.h >= 460 && mount.rect.h <= 680.5
      && Math.abs(mount.canvasCss.w - mount.content.w) <= 1 && Math.abs(mount.canvasCss.h - mount.content.h) <= 1
      && Math.abs(mount.canvasBacking.w - Math.round(mount.content.w)) <= 2
      && Math.abs(mount.canvasBacking.h - Math.round(mount.content.h)) <= 2
      && mount.countText === '0' && mount.snapshot.flowers.length === 0
      && mount.scrollW <= mount.innerW + 1,
    JSON.stringify(mount));

  await js(`window.scrollTo({ top: document.querySelector('.mod-garden-root').getBoundingClientRect().top + window.scrollY - 120, behavior: 'instant' }); true`);
  await sleep(180);
  const rect = await js(`(() => { const r = document.querySelector('.mod-garden-canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom }; })()`);
  const clickX = Math.round(rect.x + rect.w * 0.5);
  const clickY = Math.round(rect.y + rect.h * 0.86);
  async function mouse(type, x, y, buttons = 0) {
    await t.send('Input.dispatchMouseEvent', {
      type, x, y, button: 'left', buttons, clickCount: 1
    });
  }
  async function clickAt(x, y, hold = 30) {
    await mouse('mouseMoved', x, y, 0);
    await mouse('mousePressed', x, y, 1);
    await sleep(hold);
    await mouse('mouseReleased', x, y, 0);
  }
  const snap = () => js(`document.querySelector('.mod-garden-root').__garden.snapshot()`);

  await clickAt(clickX, clickY, 35);
  await sleep(80);
  const justClicked = await snap();
  check('点击下方土地种下一朵花：本次已种 1 朵，目标高度在 58%–80% 之间',
    justClicked.flowers.length === 1 && justClicked.plantedCount === 1
      && justClicked.flowers[0].targetHeight >= justClicked.flowers[0].maxHeight * 0.58 - 0.01
      && justClicked.flowers[0].targetHeight <= justClicked.flowers[0].maxHeight * 0.80 + 0.01
      && Math.abs(justClicked.flowers[0].x - (clickX - rect.x)) <= 2
      && Math.abs(justClicked.flowers[0].y - (clickY - rect.y)) <= 2,
    JSON.stringify(justClicked));

  const whisperShown = await js(`(() => {
    const root = document.querySelector('.mod-garden-root');
    const whisper = document.querySelector('.mod-garden-whisper');
    const rr = root.getBoundingClientRect();
    const wr = whisper.getBoundingClientRect();
    return {
      text: whisper.textContent.trim(),
      visible: whisper.classList.contains('is-visible'),
      below: wr.top >= rr.bottom - 0.5,
      opacity: Number(getComputedStyle(whisper).opacity)
    };
  })()`);
  check('种花后舞台下方出现提示文字「一束微光正悄悄醒来」',
    whisperShown.text === '一束微光正悄悄醒来' && whisperShown.visible && whisperShown.below && whisperShown.opacity > 0.05,
    JSON.stringify(whisperShown));

  await sleep(2100);
  const bloomed = await snap();
  const f1 = bloomed.flowers[0];
  check('松手后花茎自动长到目标高度并完全开放',
    Math.abs(f1.height - f1.targetHeight) <= 1.2
      && f1.grow >= 0.99 && f1.bloom === 1 && f1.opacity === 1,
    JSON.stringify(f1));

  // 点击天空与上方坡地不种花
  await clickAt(Math.round(rect.x + rect.w * 0.5), Math.round(rect.y + rect.h * 0.2), 30);
  await clickAt(Math.round(rect.x + rect.w * 0.5), Math.round(rect.y + rect.h * 0.72), 30);
  await sleep(70);
  const skyClick = await snap();
  check('点击上方天空与非种植区不种花', skyClick.flowers.length === 1 && skyClick.plantedCount === 1, JSON.stringify({ count: skyClick.flowers.length }));

  // Drag vertically up and horizontally.
  const dragX = Math.round(rect.x + rect.w * 0.34);
  const dragRootY = Math.round(rect.y + rect.h * 0.88);
  const dragUpY = Math.round(rect.y + rect.h * 0.46);
  await mouse('mouseMoved', dragX, dragRootY, 0);
  await mouse('mousePressed', dragX, dragRootY, 1);
  await sleep(30);
  for (let i = 1; i <= 6; i += 1) {
    const x = Math.round(dragX + i * 14);
    const y = Math.round(dragRootY + (dragUpY - dragRootY) * (i / 6));
    await mouse('mouseMoved', x, y, 1);
    await sleep(16);
  }
  await sleep(140);
  const dragging = await snap();
  const draggedFlower = dragging.flowers[dragging.flowers.length - 1];
  await mouse('mouseReleased', dragX + 84, dragUpY, 0);
  await sleep(70);
  const afterRelease = await snap();
  const releasedFlower = afterRelease.flowers[afterRelease.flowers.length - 1];
  check('按住拖动：上拖提高花茎、右拖让花茎向右弯曲且不超过 20°，松手后保持目标',
    draggedFlower.targetHeight > draggedFlower.maxHeight * 0.4
      && draggedFlower.targetBend > 0.08
      && draggedFlower.bendDeg <= 20.01
      && draggedFlower.height > 40
      && Math.abs(releasedFlower.targetHeight - draggedFlower.targetHeight) <= 0.01
      && Math.abs(releasedFlower.targetBend - draggedFlower.targetBend) <= 0.001,
    JSON.stringify({ dragging: draggedFlower, released: releasedFlower }));

  // Drag below root clamps to minimum height.
  const lowX = Math.round(rect.x + rect.w * 0.74);
  const lowRootY = Math.round(rect.y + rect.h * 0.84);
  await mouse('mouseMoved', lowX, lowRootY, 0);
  await mouse('mousePressed', lowX, lowRootY, 1);
  await sleep(25);
  await mouse('mouseMoved', lowX, Math.round(rect.y + rect.h * 0.95), 1);
  await sleep(80);
  const lowDrag = await snap();
  const lowFlower = lowDrag.flowers[lowDrag.flowers.length - 1];
  await mouse('mouseReleased', lowX, Math.round(rect.y + rect.h * 0.95), 0);
  await sleep(50);
  check('向下拖动超过根部时高度夹在最小花苞 26px', lowFlower.targetHeight === 26, JSON.stringify(lowFlower));

  // Wait for bloom then double click to plant triple.
  await sleep(2000);
  const beforeDouble = await snap();
  const doubleX = Math.round(rect.x + rect.w * 0.6);
  const doubleY = Math.round(rect.y + rect.h * 0.86);
  await clickAt(doubleX, doubleY, 25);
  await sleep(110);
  await clickAt(doubleX + 6, doubleY + 4, 25);
  await sleep(120);
  const afterDouble = await snap();
  const clusterFlowers = afterDouble.flowers.filter((flower) => flower.cluster && !flower.fading);
  check('350ms 内双击一次种 3 朵小花并标记三连种簇',
    afterDouble.plantedCount === beforeDouble.plantedCount + 3
      && clusterFlowers.length === 3
      && clusterFlowers.every((flower) => flower.targetHeight >= flower.maxHeight * 0.42 && flower.targetHeight <= flower.maxHeight * 0.58),
    JSON.stringify({ before: beforeDouble.plantedCount, after: afterDouble.plantedCount, cluster: clusterFlowers }));

  await sleep(1900);
  const clusterBloom = await snap();
  const clusterReady = clusterBloom.flowers.filter((flower) => flower.cluster && !flower.fading);
  check('三连种错峰生长后全部开放', clusterReady.length === 3 && clusterReady.every((flower) => flower.grow >= 0.99 && flower.bloom === 1),
    JSON.stringify(clusterReady));

  // Long press still -> arm super, then release slowly grows and blooms.
  const superBefore = await snap();
  const superX = Math.round(rect.x + rect.w * 0.86);
  const superY = Math.round(rect.y + rect.h * 0.88);
  await mouse('mouseMoved', superX, superY, 0);
  await mouse('mousePressed', superX, superY, 1);
  await sleep(680);
  const superHeld = await snap();
  const superFlower = superHeld.flowers[superHeld.flowers.length - 1];
  check('长按不动 600ms 进入白金色超级蓄力，但松手前不高长',
    superHeld.plantedCount === superBefore.plantedCount + 1
      && superFlower.super === true && superFlower.palette === 'radiant'
      && superFlower.targetHeight <= 26.01 && superFlower.slowGrow === false,
    JSON.stringify(superFlower));
  await mouse('mouseReleased', superX, superY, 0);
  await sleep(90);
  const superReleased = await snap();
  const srf = superReleased.flowers[superReleased.flowers.length - 1];
  check('长按原地松手：开始缓慢长高并朝超级绽放目标生长',
    Math.abs(srf.targetHeight - srf.maxHeight * 0.90) <= 0.2
      && srf.slowGrow === true && srf.height < srf.targetHeight - 20,
    JSON.stringify(srf));
  await waitFor(`(() => { const s = document.querySelector('.mod-garden-root').__garden.snapshot().flowers.find(f => f.super); return Boolean(s && s.grow >= 0.99 && s.bloom === 1); })()`, 7000);
  const superDone = await snap();
  const sf = superDone.flowers.find((flower) => flower.super);
  check('长按原地松手后的超级绽放最终高度到位并完全开放', sf && sf.grow >= 0.99 && sf.bloom === 1 && sf.bendDeg <= 20.01, JSON.stringify(sf));

  // Long press, then drag and release: must bloom at dragged height even if very short.
  const lpBefore = await snap();
  const lpX = Math.round(rect.x + rect.w * 0.7);
  const lpY = Math.round(rect.y + rect.h * 0.88);
  await mouse('mouseMoved', lpX, lpY, 0);
  await mouse('mousePressed', lpX, lpY, 1);
  await sleep(680);
  const lpArmed = await snap();
  const lpFlowerArmed = lpArmed.flowers[lpArmed.flowers.length - 1];
  const lpDragX = lpX + 48;
  const lpDragY = Math.round(rect.y + rect.h * 0.84);
  for (let i = 1; i <= 4; i += 1) {
    await mouse('mouseMoved', Math.round(lpX + (lpDragX - lpX) * (i / 4)), Math.round(lpY + (lpDragY - lpY) * (i / 4)), 1);
    await sleep(16);
  }
  await sleep(90);
  const lpDragging = await snap();
  const lpFlowerDragging = lpDragging.flowers[lpDragging.flowers.length - 1];
  await mouse('mouseReleased', lpDragX, lpDragY, 0);
  await sleep(90);
  const lpReleased = await snap();
  const lpFlowerReleased = lpReleased.flowers[lpReleased.flowers.length - 1];
  check('长按后拖动：保持白金色超级状态，角度不超过 20°，松手强制盛开',
    lpBefore.plantedCount + 1 === lpArmed.plantedCount
      && lpFlowerArmed.super === true && lpFlowerDragging.super === true
      && lpFlowerDragging.targetHeight < lpFlowerDragging.maxHeight * 0.34
      && lpFlowerDragging.bendDeg <= 20.01
      && lpFlowerReleased.forceBloom === true && Math.abs(lpFlowerReleased.targetHeight - lpFlowerDragging.targetHeight) <= 0.01,
    JSON.stringify({ armed: lpFlowerArmed, dragging: lpFlowerDragging, released: lpFlowerReleased }));
  await waitFor(`(() => { const f = document.querySelector('.mod-garden-root').__garden.snapshot().flowers; const last = f[f.length - 1]; return Boolean(last && last.forceBloom && last.bloom === 1); })()`, 4000);
  const lpDone = await snap();
  const lpFlowerDone = lpDone.flowers[lpDone.flowers.length - 1];
  check('长按后拖动松手的短花也被强制完全绽放',
    lpFlowerDone.bloom === 1 && lpFlowerDone.super === true && lpFlowerDone.bendDeg <= 20.01,
    JSON.stringify(lpFlowerDone));

  // Press and move > 6px then hold: must not trigger super.
  const beforeMoveHold = await snap();
  const moveHoldX = Math.round(rect.x + rect.w * 0.46);
  const moveHoldY = Math.round(rect.y + rect.h * 0.86);
  await mouse('mouseMoved', moveHoldX, moveHoldY, 0);
  await mouse('mousePressed', moveHoldX, moveHoldY, 1);
  await mouse('mouseMoved', moveHoldX + 20, moveHoldY - 10, 1);
  await sleep(680);
  const movedHold = await snap();
  await mouse('mouseReleased', moveHoldX + 20, moveHoldY - 10, 0);
  await sleep(60);
  const movedFlower = movedHold.flowers[movedHold.flowers.length - 1];
  check('按住后移动超过 6px 进入拖动，不误触发超级绽放',
    movedHold.plantedCount === beforeMoveHold.plantedCount + 1
      && movedFlower.super === false && movedFlower.palette !== 'radiant',
    JSON.stringify(movedFlower));

  // Synthetic second pointer must be ignored during an active gesture.
  const synthStart = await snap();
  await js(`(() => {
    const canvas = document.querySelector('.mod-garden-canvas');
    const r = canvas.getBoundingClientRect();
    const fire = (type, id, fx, fy) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 11,
      clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, button: 0, buttons: type === 'pointerup' ? 0 : 1
    }));
    fire('pointerdown', 11, 0.2, 0.86);
    fire('pointerdown', 12, 0.8, 0.9);
    fire('pointerup', 12, 0.8, 0.9);
    fire('pointerup', 11, 0.2, 0.86);
    return true;
  })()`);
  await sleep(90);
  const synthEnd = await snap();
  check('多指触控只响应第一根手指，第二根不抢种花也不抢拖拽',
    synthEnd.plantedCount === synthStart.plantedCount + 1,
    JSON.stringify({ before: synthStart.plantedCount, after: synthEnd.plantedCount }));

  // Capacity cap 18 and oldest fades.
  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await sleep(920);
  const clearedWait = await snap();
  check('清空花园：累计归零、淡出移除全部花朵并隐藏提示文字',
    clearedWait.plantedCount === 0 && clearedWait.flowers.length === 0
      && (await js(`document.querySelector('.mod-garden-root').dataset.flowerCount`)) === '0'
      && (await js(`(() => { const w = document.querySelector('.mod-garden-whisper'); return !w.classList.contains('is-visible') && w.textContent === ''; })()`)),
    JSON.stringify(clearedWait));

  for (let i = 0; i < 20; i += 1) {
    const x = Math.round(rect.x + 48 + i * Math.max(34, (rect.w - 96) / 20));
    const y = Math.round(rect.y + rect.h * (0.82 + (i % 4) * 0.028));
    await clickAt(x, y, 12);
    await sleep(10);
  }
  await sleep(120);
  const capped = await snap();
  check('超过 18 朵容量时最老的花开始淡出，活跃花不超过 18',
    capped.flowers.length <= 20
      && capped.flowers.filter((flower) => !flower.fading).length <= 18
      && capped.flowers.some((flower) => flower.fading),
    JSON.stringify({ total: capped.flowers.length, active: capped.flowers.filter((f) => !f.fading).length, fading: capped.flowers.filter((f) => f.fading).length }));
  await sleep(900);
  const cappedSettled = await snap();
  check('淡出结束后花园稳定保留 18 朵', cappedSettled.flowers.length === 18 && cappedSettled.flowers.every((flower) => !flower.fading),
    JSON.stringify({ total: cappedSettled.flowers.length }));

  // Static gradient background does not change garden surface.
  const lookBefore = await js(`(() => {
    const root = document.querySelector('.mod-garden-root');
    const cs = getComputedStyle(root);
    const btn = root.querySelector('[data-garden-clear]');
    const bs = getComputedStyle(btn);
    return { bg: cs.backgroundColor, border: cs.borderTopColor, radius: cs.borderRadius, btnBg: bs.backgroundColor, btnColor: bs.color, hasCanvas: Boolean(root.querySelector('canvas')) };
  })()`);
  await js(`document.documentElement.dataset.contrast = 'high'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(240);
  const lookStatic = await js(`(() => {
    const root = document.querySelector('.mod-garden-root');
    const cs = getComputedStyle(root);
    const btn = root.querySelector('[data-garden-clear]');
    const bs = getComputedStyle(btn);
    return { bg: cs.backgroundColor, border: cs.borderTopColor, radius: cs.borderRadius, btnBg: bs.backgroundColor, btnColor: bs.color, hasCanvas: Boolean(root.querySelector('canvas')) };
  })()`);
  await js(`delete document.documentElement.dataset.contrast; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  check('静态渐变背景下花园舞台与按钮样式保持普通模式原样',
    JSON.stringify(lookBefore) === JSON.stringify(lookStatic) && lookStatic.hasCanvas,
    JSON.stringify({ lookBefore, lookStatic }));

  // Theme switch redraws without errors.
  await js(`document.documentElement.dataset.accent = 'pink'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(160);
  await js(`delete document.documentElement.dataset.accent; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(100);
  check('切换外观主题时背景重绘无异常且舞台仍在', await js(`Boolean(document.querySelector('.mod-garden-root')?.__garden)`));

  // Route cleanup.
  await js(`window.__oldGardenRoot = document.querySelector('.mod-garden-root'); true`);
  await t.goto('tools', 650);
  await waitFor(`!document.querySelector('.mod-garden-root')`, 6000);
  const cleaned = await js(`({
    hook: typeof window.__oldGardenRoot?.__garden,
    inDom: document.contains(window.__oldGardenRoot)
  })`);
  check('离开路由后清理调试钩子且旧舞台脱离文档', cleaned.hook === 'undefined' && cleaned.inDom === false, JSON.stringify(cleaned));
  await js(`delete window.__oldGardenRoot; true`);

  /* ---------------------------------------------------------------------
     Mobile one-screen matrix
     --------------------------------------------------------------------- */
  const mobileViewports = [
    [390, 844], [390, 722], [380, 682], [375, 667], [360, 640], [320, 568]
  ];
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  for (const [vw, vh] of mobileViewports) {
    await t.setViewport(vw, vh, { mobile: true, touch: true, dpr: 2 });
    await t.goto('tools', 320);
    await t.goto('tool/garden', 760);
    await waitFor(`Boolean(document.querySelector('.mod-garden-root')?.__garden) && document.querySelector('.mod-garden-canvas')?.width > 0`, 8000);
    await sleep(240);
    const layout = await js(`(() => {
      const root = document.querySelector('.mod-garden-root');
      const header = document.querySelector('.site-header');
      const canvas = root.querySelector('.mod-garden-canvas');
      const clear = root.querySelector('[data-garden-clear]');
      const count = root.querySelector('.mod-garden-count');
      const hint = root.querySelector('.mod-garden-hint');
      const whisper = document.querySelector('.mod-garden-whisper');
      const rr = root.getBoundingClientRect();
      const hr = header ? header.getBoundingClientRect() : { bottom: 0 };
      const wr = whisper.getBoundingClientRect();
      const cr = clear.getBoundingClientRect();
      const nr = count.getBoundingClientRect();
      const rects = [clear, count, hint].map((el) => el.getBoundingClientRect());
      return {
        root: { top: rr.top, bottom: rr.bottom, left: rr.left, right: rr.right, w: rr.width, h: rr.height, clientW: root.clientWidth, clientH: root.clientHeight },
        whisper: { top: wr.top, bottom: wr.bottom, left: wr.left, right: wr.right, h: wr.height },
        whisperText: whisper.textContent,
        headerBottom: hr.bottom,
        clearH: cr.height,
        clearIn: cr.left >= rr.left - 0.5 && cr.right <= rr.right + 0.5 && cr.top >= rr.top - 0.5 && cr.bottom <= rr.bottom + 0.5,
        countIn: nr.left >= rr.left - 0.5 && nr.right <= rr.right + 0.5 && nr.top >= rr.top - 0.5,
        allIn: rects.every((r) => r.left >= rr.left - 0.5 && r.right <= rr.right + 0.5),
        scrollW: document.documentElement.scrollWidth,
        innerW: innerWidth,
        innerH: innerHeight,
        canvasBacking: { w: canvas.width, h: canvas.height },
        dpr: devicePixelRatio
      };
    })()`);
    check(`手机 ${vw}×${vh}：自动贴齐吸顶导航，舞台与下方提示位收进一屏，无横向溢出`,
      layout.root.top >= layout.headerBottom - 0.5
        && layout.root.top <= layout.headerBottom + 7
        && layout.whisper.h >= 24
        && layout.whisper.top >= layout.root.bottom - 0.5
        && layout.whisper.bottom <= layout.innerH + 1
        && layout.whisper.bottom >= layout.innerH - 12
        && layout.root.h >= layout.innerH - layout.headerBottom - 50
        && layout.root.w <= vw && layout.root.left >= -0.5 && layout.root.right <= vw + 0.5
        && layout.whisper.left >= -0.5 && layout.whisper.right <= vw + 0.5
        && layout.scrollW <= layout.innerW + 1
        && layout.clearH >= 44
        && layout.clearIn && layout.countIn && layout.allIn
        && Math.abs(layout.canvasBacking.w - Math.round(layout.root.clientW * Math.min(layout.dpr, 2))) <= 2,
      JSON.stringify(layout));
  }

  // Mobile touch: tap to plant, drag to grow/bend, double tap trio.
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await t.goto('tools', 300);
  await t.goto('tool/garden', 760);
  await waitFor(`Boolean(document.querySelector('.mod-garden-root')?.__garden)`, 8000);
  await sleep(220);
  const mrect = await js(`(() => { const r = document.querySelector('.mod-garden-root').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const tapX = Math.round(mrect.x + mrect.w * 0.5);
  const tapY = Math.round(mrect.y + mrect.h * 0.86);
  await t.tapPoint(tapX, tapY, 45);
  await sleep(90);
  const touchTap = await snap();
  check('手机触摸点击下方土地种下一朵花', touchTap.plantedCount === 1 && touchTap.flowers.length === 1 && touchTap.flowers[0].targetHeight >= touchTap.flowers[0].maxHeight * 0.58 - 0.01,
    JSON.stringify(touchTap));

  const dragTouchX = Math.round(mrect.x + mrect.w * 0.32);
  const dragTouchY = Math.round(mrect.y + mrect.h * 0.88);
  await t.touch('touchStart', [{ x: dragTouchX, y: dragTouchY, id: 1 }]);
  await sleep(30);
  for (let i = 1; i <= 5; i += 1) {
    await t.touch('touchMove', [{ x: dragTouchX + i * 16, y: dragTouchY - i * 60, id: 1 }]);
    await sleep(18);
  }
  await sleep(120);
  const touchDragging = await snap();
  const tf = touchDragging.flowers[touchDragging.flowers.length - 1];
  await t.touch('touchEnd', []);
  await sleep(70);
  const touchReleased = await snap();
  const trf = touchReleased.flowers[touchReleased.flowers.length - 1];
  check('手机触摸拖动可调高并弯曲且不超过 20°，松手保持目标',
    tf.targetHeight > tf.maxHeight * 0.35 && tf.targetBend > 0.06 && tf.bendDeg <= 20.01
      && Math.abs(trf.targetHeight - tf.targetHeight) <= 0.01 && Math.abs(trf.targetBend - tf.targetBend) <= 0.001,
    JSON.stringify({ tf, trf }));

  const dtX = Math.round(mrect.x + mrect.w * 0.68);
  const dtY = Math.round(mrect.y + mrect.h * 0.86);
  const beforeTapDouble = await snap();
  await t.tapPoint(dtX, dtY, 28);
  await sleep(70);
  await t.tapPoint(dtX + 4, dtY + 3, 28);
  await sleep(140);
  const touchDouble = await snap();
  check('手机双点触发三连种', touchDouble.plantedCount === beforeTapDouble.plantedCount + 3
    && touchDouble.flowers.filter((flower) => flower.cluster && !flower.fading).length >= 3,
    JSON.stringify({ before: beforeTapDouble.plantedCount, after: touchDouble.plantedCount, cluster: touchDouble.flowers.filter((f) => f.cluster) }));

  // Landscape 844x390 compact one-screen.
  await t.setViewport(844, 390, { mobile: true, touch: true, dpr: 2 });
  await t.goto('tools', 300);
  await t.goto('tool/garden', 760);
  await waitFor(`Boolean(document.querySelector('.mod-garden-root')?.__garden)`, 8000);
  await sleep(220);
  const landscape = await js(`(() => {
    const root = document.querySelector('.mod-garden-root');
    const header = document.querySelector('.site-header');
    const bottomHud = root.querySelector('.mod-garden-hud--bottom');
    const hint = root.querySelector('.mod-garden-hint');
    const whisper = document.querySelector('.mod-garden-whisper');
    const rr = root.getBoundingClientRect();
    const hr = header ? header.getBoundingClientRect() : { bottom: 0 };
    const ir = hint.getBoundingClientRect();
    const wr = whisper.getBoundingClientRect();
    return {
      top: rr.top, bottom: rr.bottom, left: rr.left, right: rr.right, w: rr.width, h: rr.height,
      whisper: { top: wr.top, bottom: wr.bottom, h: wr.height },
      headerBottom: hr.bottom, innerH: innerHeight, innerW: innerWidth,
      bottomHudDisplay: getComputedStyle(bottomHud).display,
      hintH: ir.height, hintDisplay: getComputedStyle(hint).display,
      scrollW: document.documentElement.scrollWidth,
      clearH: root.querySelector('[data-garden-clear]').getBoundingClientRect().height
    };
  })()`);
  check('横屏 844×390：自动对齐、全宽矮舞台与下方提示位一屏完整，底部提示隐藏且说明保持单行',
    landscape.top >= landscape.headerBottom - 0.5
      && landscape.top <= landscape.headerBottom + 8
      && landscape.whisper.h >= 24
      && landscape.whisper.top >= landscape.bottom - 0.5
      && landscape.whisper.bottom <= landscape.innerH + 1
      && landscape.whisper.bottom >= landscape.innerH - 12
      && landscape.w <= landscape.innerW && landscape.left >= -0.5 && landscape.right <= landscape.innerW + 0.5
      && landscape.bottomHudDisplay === 'none'
      && landscape.hintDisplay !== 'none' && landscape.hintH <= 26
      && landscape.scrollW <= landscape.innerW + 1
      && landscape.clearH >= 36,
    JSON.stringify(landscape));

  /* ---------------------------------------------------------------------
     Reduced motion
     --------------------------------------------------------------------- */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(true);
  await t.goto('tool/garden', 750);
  await waitFor(`Boolean(document.querySelector('.mod-garden-root')?.__garden)`, 8000);
  await sleep(220);
  await js(`window.scrollTo({ top: document.querySelector('.mod-garden-root').getBoundingClientRect().top + window.scrollY - 120, behavior: 'instant' }); true`);
  await sleep(180);
  const rmRect = await js(`(() => { const r = document.querySelector('.mod-garden-canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const rmX = Math.round(rmRect.x + rmRect.w * 0.5);
  const rmY = Math.round(rmRect.y + rmRect.h * 0.86);
  await clickAt(rmX, rmY, 35);
  await sleep(70);
  const reducedClick = await snap();
  const rf = reducedClick.flowers[0];
  check('减弱动效：点击松手直接落最终高度并完全开放',
    reducedClick.reduced === true && rf
      && Math.abs(rf.height - rf.targetHeight) <= 0.01 && rf.bloom === 1 && rf.grow >= 0.999,
    JSON.stringify(rf));

  const rmDragX = Math.round(rmRect.x + rmRect.w * 0.3);
  const rmDragY = Math.round(rmRect.y + rmRect.h * 0.88);
  await mouse('mouseMoved', rmDragX, rmDragY, 0);
  await mouse('mousePressed', rmDragX, rmDragY, 1);
  await mouse('mouseMoved', rmDragX + 40, rmDragY - 120, 1);
  await sleep(40);
  const reducedDrag = await snap();
  const rdf = reducedDrag.flowers[reducedDrag.flowers.length - 1];
  await mouse('mouseReleased', rmDragX + 40, rmDragY - 120, 0);
  await sleep(40);
  check('减弱动效：拖动高度与弯曲立即跟手',
    Math.abs(rdf.height - rdf.targetHeight) <= 0.01 && Math.abs(rdf.bend - rdf.targetBend) <= 0.0001 && rdf.height > 26,
    JSON.stringify(rdf));

  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await sleep(30);
  const reducedClear = await snap();
  check('减弱动效：清空花园直接移除无淡出残留', reducedClear.flowers.length === 0 && reducedClear.plantedCount === 0, JSON.stringify(reducedClear));

  await t.setReducedMotion(false);
  await sleep(80);

  check('微光花园全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);