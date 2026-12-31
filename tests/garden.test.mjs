/**
 * 微光花园（#tool/garden）回归：
 * 1. 纯函数：种植区、高度 / 弯曲夹取、生长缓动、开花门控、点击范围与容量；
 * 2. 桌面端真实点击种花、六个品种字段、自动生长与逐圈开花；
 * 3. 点击已有花：摇晃 / 花粉星尘 / 提亮 / 风铃状态；音效静音切换；
 * 4. 按住上下拖动调高 / 压低、左右弯曲，松手保持目标并回弹；
 * 5. 双击三连种错落排开、长按 600ms 超级绽放（光环 / 粒子 / 和弦音）；
 * 6. 清空花园二次确认、解散动画、撤销恢复、超容量最老淡出；
 * 7. 本地存档恢复布局、清空后重置、PNG 明信片导出（1200×800）；
 * 8. 减弱动效瞬态落位、静态渐变背景不改表面、主题切换、离场清理（含音频与悬浮鲸鱼避让）；
 * 9. 手机竖屏 390/380/375/360/320 与横屏 844×390 一屏完整、无横向溢出、触控 ≥44px。
 * 运行：TEST_SHOTS_DIR=/tmp/garden-shots node tests/garden.test.mjs
 */
import * as garden from '../modules/tools/garden.js';
import { launchTestSite } from './helpers/browser.mjs';

const t = await launchTestSite({ name: 'garden' });
let code = 1;
const shotNames = [];

try {
  const { js, sleep, waitFor, check } = t;

  async function resetStorage() {
    await js(`(() => {
      try {
        localStorage.removeItem('glow-garden:v2');
        localStorage.removeItem('glow-garden:v2:muted');
      } catch (e) {}
      return true;
    })()`);
  }
  async function openGarden({ fresh = true, settle = 240 } = {}) {
    if (fresh) await resetStorage();
    await t.goto('tool/garden', 750);
    await waitFor(`Boolean(document.querySelector('.mod-garden-root')?.__garden) && document.querySelector('.mod-garden-canvas')?.width > 0`, 9000);
    await sleep(settle);
  }
  async function freshViaTools({ fresh = true } = {}) {
    await t.goto('tools', 300);
    if (fresh) await resetStorage();
    await openGarden({ fresh: false });
  }
  const snap = () => js(`document.querySelector('.mod-garden-root').__garden.snapshot()`);
  const waitAllBloom = (timeout = 8000) => waitFor(`(() => {
    const s = document.querySelector('.mod-garden-root')?.__garden?.snapshot();
    if (!s || !s.flowers.length) return false;
    return s.flowers.every((f) => f.fading || (f.plantDelay <= 0 && f.grow >= 0.99 && f.bloom >= 0.999));
  })()`, timeout);
  const waitNoFlowers = (timeout = 6000) => waitFor(`document.querySelector('.mod-garden-root')?.__garden?.snapshot().flowers.length === 0`, timeout);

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
     Desktop mount
     --------------------------------------------------------------------- */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tools', 500);
  await resetStorage();
  await waitFor(`document.querySelectorAll('#tool-list .module-card').length === 7`, 6000);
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

  await openGarden({ fresh: false });
  const mount = await js(`(() => {
    const root = document.querySelector('.mod-garden-root');
    const canvas = root.querySelector('.mod-garden-canvas');
    const rect = root.getBoundingClientRect();
    const cRect = canvas.getBoundingClientRect();
    const whisper = document.querySelector('.mod-garden-whisper');
    const sound = root.parentElement.querySelector('[data-garden-sound]');
    const exp = root.parentElement.querySelector('[data-garden-export]');
    const undo = root.parentElement.querySelector('[data-garden-undo]');
    return {
      hash: location.hash,
      title: document.querySelector('#tool-detail-title')?.getAttribute('aria-label') || document.querySelector('#tool-detail-title')?.textContent?.trim() || '',
      kicker: root.querySelector('.mod-garden-kicker')?.textContent.trim() || '',
      hint: root.querySelector('.mod-garden-hint')?.textContent.trim() || '',
      footerHint: whisper?.textContent.trim() || '',
      rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height, bottom: rect.bottom },
      content: { w: root.clientWidth, h: root.clientHeight },
      canvasCss: { w: cRect.width, h: cRect.height },
      canvasBacking: { w: canvas.width, h: canvas.height },
      countText: root.querySelector('[data-garden-count]')?.textContent || '',
      scrollW: document.documentElement.scrollWidth,
      innerW: innerWidth,
      hasSound: Boolean(sound), soundPressed: sound?.getAttribute('aria-pressed') || '',
      hasExport: Boolean(exp), undoHidden: Boolean(undo?.hidden),
      liveClass: document.documentElement.classList.contains('garden-route-live'),
      snapshot: root.__garden.snapshot()
    };
  })()`);
  check('桌面挂载：路由/标题/舞台尺寸/画布缓冲正确，初始无花且 HUD 工具齐全',
    mount.hash === '#tool/garden' && mount.title === '微光花园' && mount.kicker === 'GLOW_GARDEN.EXE'
      && mount.hint.length > 4 && mount.hint.length <= 16
      && mount.footerHint === '双击三连 · 长按 600ms 蓄力'
      && mount.rect.h >= 460 && mount.rect.h <= 680.5
      && Math.abs(mount.canvasCss.w - mount.content.w) <= 1 && Math.abs(mount.canvasCss.h - mount.content.h) <= 1
      && Math.abs(mount.canvasBacking.w - Math.round(mount.content.w)) <= 2
      && Math.abs(mount.canvasBacking.h - Math.round(mount.content.h)) <= 2
      && mount.countText === '0' && mount.snapshot.flowers.length === 0 && mount.snapshot.pokes === 0
      && mount.hasSound && mount.soundPressed === 'true' && mount.hasExport && mount.undoHidden
      && mount.liveClass && mount.scrollW <= mount.innerW + 1,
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
  function headClientPoint(snapshot, flower, canvasRect) {
    const bendX = Math.min(Math.max(flower.bend * flower.height, 20 - flower.x), snapshot.width - 20 - flower.x);
    const hx = flower.x + bendX;
    const hy = flower.y - flower.height;
    return {
      x: canvasRect.x + (hx / snapshot.width) * canvasRect.w,
      y: canvasRect.y + (hy / snapshot.height) * canvasRect.h
    };
  }

  /* ---------------------------------------------------------------------
     Plant, bloom, click-flower, drag
     --------------------------------------------------------------------- */
  await clickAt(clickX, clickY, 35);
  await sleep(70);
  const justClicked = await snap();
  const kindSet = ['lotus', 'daisy', 'bell', 'star', 'dandelion', 'mushroom'];
  check('点击下方土地种下一朵花：本次已种 1 朵、目标高度 58%–80%、品种合法并带土壤粒子',
    justClicked.flowers.length === 1 && justClicked.plantedCount === 1
      && justClicked.flowers[0].targetHeight >= justClicked.flowers[0].maxHeight * 0.58 - 0.01
      && justClicked.flowers[0].targetHeight <= justClicked.flowers[0].maxHeight * 0.80 + 0.01
      && Math.abs(justClicked.flowers[0].x - (clickX - rect.x)) <= 2
      && Math.abs(justClicked.flowers[0].y - (clickY - rect.y)) <= 2
      && kindSet.includes(justClicked.flowers[0].kind)
      && justClicked.particlesActive > 0,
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
  check('种花后舞台下方单条 HUD 显示提示文字「一束微光正悄悄醒来」',
    whisperShown.text === '一束微光正悄悄醒来' && whisperShown.visible && whisperShown.below && whisperShown.opacity > 0.05,
    JSON.stringify(whisperShown));

  await waitFor(`document.querySelector('.mod-garden-root').__garden.snapshot().flowers[0]?.bloom >= 0.999`, 7000);
  const bloomed = await snap();
  const f1 = bloomed.flowers[0];
  check('松手后花茎自动长到目标高度并完全开放',
    Math.abs(f1.height - f1.targetHeight) <= 1.2
      && f1.grow >= 0.99 && f1.bloom === 1 && f1.opacity === 1 && f1.pop >= 0.999,
    JSON.stringify(f1));
  await sleep(300);
  const hintRestored = await js(`document.querySelector('.mod-garden-whisper').textContent.trim()`);
  check('提示文字展示片刻后自动还原为单条 HUD 操作提示', hintRestored === '双击三连 · 长按 600ms 蓄力', hintRestored);

  // Click sky / non-plantable slope: no planting, no poke.
  await clickAt(Math.round(rect.x + rect.w * 0.5), Math.round(rect.y + rect.h * 0.2), 30);
  await clickAt(Math.round(rect.x + rect.w * 0.5), Math.round(rect.y + rect.h * 0.72), 30);
  await sleep(70);
  const skyClick = await snap();
  check('点击上方天空与非种植区不种花', skyClick.flowers.length === 1 && skyClick.plantedCount === 1, JSON.stringify({ count: skyClick.flowers.length }));

  // Click the existing bloom: shiver + pollen + brighten + chime hook; no new flower.
  const liveRect = await js(`(() => { const r = document.querySelector('.mod-garden-canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const headPoint = headClientPoint(bloomed, f1, liveRect);
  const beforePoke = await snap();
  await clickAt(headPoint.x, headPoint.y, 30);
  await sleep(55);
  const poked = await snap();
  const pokedFlower = poked.flowers.find((flower) => flower.id === f1.id);
  check('轻点已有花朵：不新增花朵，触发摇晃 / 提亮 / 花粉星光与风铃',
    poked.plantedCount === beforePoke.plantedCount && poked.flowers.length === beforePoke.flowers.length
      && poked.pokes === beforePoke.pokes + 1
      && pokedFlower && pokedFlower.shake > 0.05 && pokedFlower.poke > 0.1
      && Math.abs(pokedFlower.nod) > 0.1
      && poked.particlesActive > 0,
    JSON.stringify({ pokes: poked.pokes, pokedFlower, particles: poked.particlesActive }));
  check('首次交互后已初始化 Web Audio 并默认开启风铃', poked.audioReady === true && poked.soundOn === true, JSON.stringify({ audioReady: poked.audioReady, soundOn: poked.soundOn }));

  // Mute toggle.
  await js(`document.querySelector('[data-garden-sound]').click(); true`);
  await sleep(60);
  const muted = await snap();
  const mutedAttrs = await js(`(() => { const b = document.querySelector('[data-garden-sound]'); return { pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label'), cls: b.classList.contains('is-muted') }; })()`);
  check('音效开关可静音：状态按钮同步 aria-pressed / aria-label / 样式', muted.soundOn === false && mutedAttrs.pressed === 'false' && mutedAttrs.label === '风铃音效：关' && mutedAttrs.cls, JSON.stringify({ muted, mutedAttrs }));
  await js(`document.querySelector('[data-garden-sound]').click(); true`);
  await sleep(50);
  const unmuted = await snap();
  check('音效开关再次点击恢复开启', unmuted.soundOn === true, JSON.stringify({ soundOn: unmuted.soundOn }));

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
  await sleep(45);
  const afterRelease = await snap();
  const releasedFlower = afterRelease.flowers[afterRelease.flowers.length - 1];
  check('按住拖动：上拖提高花茎、右拖让花茎向右弯曲且不超过 20°，松手保持目标并回弹',
    draggedFlower.targetHeight > draggedFlower.maxHeight * 0.4
      && draggedFlower.targetBend > 0.08
      && draggedFlower.bendDeg <= 20.01
      && draggedFlower.height > 40
      && Math.abs(releasedFlower.targetHeight - draggedFlower.targetHeight) <= 0.01
      && Math.abs(releasedFlower.targetBend - draggedFlower.targetBend) <= 0.001
      && Math.abs(releasedFlower.nod) > 0.05,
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
  await waitAllBloom(8000);
  await sleep(120);
  const beforeDouble = await snap();
  const doubleX = Math.round(rect.x + rect.w * 0.6);
  const doubleY = Math.round(rect.y + rect.h * 0.86);
  await clickAt(doubleX, doubleY, 25);
  await sleep(110);
  await clickAt(doubleX + 6, doubleY + 4, 25);
  await sleep(140);
  const afterDouble = await snap();
  const clusterFlowers = afterDouble.flowers.filter((flower) => flower.cluster && !flower.fading);
  const clusterSpread = Math.max(...clusterFlowers.map((flower) => flower.x)) - Math.min(...clusterFlowers.map((flower) => flower.x));
  check('350ms 内双击一次种 3 朵小花：错落排开并标记三连种簇',
    afterDouble.plantedCount === beforeDouble.plantedCount + 3
      && clusterFlowers.length === 3
      && clusterFlowers.every((flower) => flower.targetHeight >= flower.maxHeight * 0.42 && flower.targetHeight <= flower.maxHeight * 0.58)
      && clusterSpread >= 18
      && clusterFlowers.some((flower) => flower.plantDelay > 0),
    JSON.stringify({ before: beforeDouble.plantedCount, after: afterDouble.plantedCount, cluster: clusterFlowers, spread: clusterSpread }));

  await waitFor(`(() => { const f = document.querySelector('.mod-garden-root').__garden.snapshot().flowers.filter((x) => x.cluster && !x.fading); return f.length === 3 && f.every((x) => x.plantDelay <= 0 && x.grow >= 0.99 && x.bloom >= 0.999); })()`, 9000);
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
  check('长按不动 600ms 进入白金色超级蓄力（金色光环/粒子），松手前不高长',
    superHeld.plantedCount === superBefore.plantedCount + 1
      && superFlower.super === true && superFlower.palette === 'radiant' && (superFlower.kind === 'lotus' || superFlower.kind === 'star')
      && superFlower.targetHeight <= 26.01 && superFlower.slowGrow === false
      && superHeld.particlesActive > 0,
    JSON.stringify(superFlower));
  await mouse('mouseReleased', superX, superY, 0);
  await sleep(90);
  const superReleased = await snap();
  const srf = superReleased.flowers[superReleased.flowers.length - 1];
  check('长按原地松手：开始缓慢长高并朝超级绽放目标生长，爆出光环粒子与和弦音',
    Math.abs(srf.targetHeight - srf.maxHeight * 0.90) <= 0.2
      && srf.slowGrow === true && srf.height < srf.targetHeight - 20
      && superReleased.particlesActive > 0,
    JSON.stringify({ srf, particles: superReleased.particlesActive }));
  await waitFor(`(() => { const s = document.querySelector('.mod-garden-root').__garden.snapshot().flowers.find(f => f.super); return Boolean(s && s.grow >= 0.99 && s.bloom === 1); })()`, 9000);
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
  await waitFor(`(() => { const f = document.querySelector('.mod-garden-root').__garden.snapshot().flowers; const last = f[f.length - 1]; return Boolean(last && last.forceBloom && last.bloom === 1); })()`, 5000);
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

  /* ---------------------------------------------------------------------
     Clear: two-step confirm, dissolve, undo
     --------------------------------------------------------------------- */
  const beforeClear = await snap();
  const beforeKinds = beforeClear.flowers.filter((f) => !f.fading).map((f) => f.kind).sort().join(',');
  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await sleep(70);
  const armed = await snap();
  const armedLabel = await js(`(() => { const b = document.querySelector('[data-garden-clear]'); return { full: b.querySelector('[data-garden-clear-full]')?.textContent, short: b.querySelector('[data-garden-clear-short]')?.textContent, aria: b.getAttribute('aria-label'), cls: b.classList.contains('is-arming'), text: document.querySelector('.mod-garden-whisper').textContent.trim() }; })()`);
  check('清空防误触：第一次点击仅进入确认态，不立即移除花朵',
    armed.clearArmed === true && armed.flowers.length === beforeClear.flowers.length
      && armed.plantedCount === beforeClear.plantedCount
      && armedLabel.full === '确认清空' && armedLabel.short === '确认' && armedLabel.cls
      && armedLabel.aria.includes('确认') && armedLabel.text === '再点一次确认清空',
    JSON.stringify({ armed: { clearArmed: armed.clearArmed, n: armed.flowers.length }, armedLabel }));

  await sleep(120);
  const stillArmed = await snap();
  check('确认态短暂停留在 2.6s 窗口内，未被误清空', stillArmed.clearArmed === true && stillArmed.flowers.length === beforeClear.flowers.length, JSON.stringify({ n: stillArmed.flowers.length }));

  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await sleep(80);
  const clearing = await snap();
  const undoUi = await js(`(() => { const b = document.querySelector('[data-garden-undo]'); return { hidden: b.hidden, label: b.textContent.trim(), text: document.querySelector('.mod-garden-whisper').textContent.trim() }; })()`);
  check('第二次点击确认后开始渐隐消散并展示撤销按钮（非瞬间全没）',
    clearing.clearArmed === false && clearing.plantedCount === 0 && clearing.undoAvailable === true
      && clearing.flowers.some((flower) => flower.fading)
      && undoUi.hidden === false && undoUi.label === '撤销' && undoUi.text.includes('可撤销'),
    JSON.stringify({ clearing: { n: clearing.flowers.length, fading: clearing.flowers.filter((f) => f.fading).length, planted: clearing.plantedCount, undo: clearing.undoAvailable }, undoUi }));

  await waitNoFlowers(6000);
  const clearedWait = await snap();
  check('清空动画结束后累计归零、花朵全部移除且花数属性为 0',
    clearedWait.plantedCount === 0 && clearedWait.flowers.length === 0
      && (await js(`document.querySelector('.mod-garden-root').dataset.flowerCount`)) === '0',
    JSON.stringify(clearedWait));

  await js(`document.querySelector('[data-garden-undo]').click(); true`);
  await sleep(140);
  const undone = await snap();
  const undoneKinds = undone.flowers.map((f) => f.kind).sort().join(',');
  const undoAfter = await js(`(() => ({ hidden: document.querySelector('[data-garden-undo]').hidden, text: document.querySelector('.mod-garden-whisper').textContent.trim() }))()`);
  check('撤销清空：恢复全部花朵、累计数量与品种，撤销按钮隐藏',
    undone.flowers.length === beforeClear.flowers.length
      && undone.plantedCount === beforeClear.plantedCount
      && undoneKinds === beforeKinds
      && undone.undoAvailable === false
      && undoAfter.hidden === true && undoAfter.text === '花园已恢复',
    JSON.stringify({ expect: beforeClear.flowers.length, got: undone.flowers.length, kinds: undoneKinds === beforeKinds, undoAfter }));

  // Clear again (two taps) to reset before capacity test.
  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await sleep(40);
  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await waitNoFlowers(6000);

  /* ---------------------------------------------------------------------
     Capacity, postcard export, desktop showcase screenshot
     --------------------------------------------------------------------- */
  for (let i = 0; i < 20; i += 1) {
    const x = Math.round(rect.x + 48 + i * Math.max(34, (rect.w - 96) / 20));
    const y = Math.round(rect.y + rect.h * (0.82 + (i % 4) * 0.028));
    await clickAt(x, y, 12);
    await sleep(10);
  }
  await sleep(150);
  const capped = await snap();
  check('超过 18 朵容量时最老的花开始淡出，活跃花不超过 18',
    capped.flowers.filter((flower) => !flower.fading).length <= 18
      && capped.flowers.length <= 24
      && capped.flowers.some((flower) => flower.fading),
    JSON.stringify({ total: capped.flowers.length, active: capped.flowers.filter((f) => !f.fading).length, fading: capped.flowers.filter((f) => f.fading).length }));
  await waitFor(`(() => { const s = document.querySelector('.mod-garden-root').__garden.snapshot(); return s.flowers.length === 18 && s.flowers.every((f) => !f.fading); })()`, 7000);
  const cappedSettled = await snap();
  check('淡出结束后花园稳定保留 18 朵',
    cappedSettled.flowers.length === 18 && cappedSettled.flowers.every((flower) => !flower.fading),
    JSON.stringify({ total: cappedSettled.flowers.length, kinds: cappedSettled.kindCount }));

  await waitAllBloom(10000);
  const kindCoverage = await snap();
  check('多品种花朵：已种花园覆盖多种品种且均正常开花',
    Object.keys(kindCoverage.kindCount).length >= 2
      && Object.entries(kindCoverage.kindCount).every(([k, n]) => kindSet.includes(k) && n > 0)
      && kindCoverage.flowers.every((flower) => flower.bloom >= 0.999 && flower.grow >= 0.99),
    JSON.stringify(kindCoverage.kindCount));

  // Export postcard: pure local canvas, 1200×800 PNG.
  const exportInfo = await js(`document.querySelector('.mod-garden-root').__garden.exportInfo()`);
  check('导出明信片：纯本地 Canvas 生成 1200×800 PNG Blob',
    exportInfo && exportInfo.type === 'image/png' && exportInfo.width === 1200 && exportInfo.height === 800 && exportInfo.size > 8000,
    JSON.stringify(exportInfo));

  await js(`(() => {
    window.__gardenDownload = null;
    window.__origAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      window.__gardenDownload = { download: this.download, hrefHead: String(this.href).slice(0, 5) };
    };
    document.querySelector('[data-garden-export]').click();
    return true;
  })()`);
  await waitFor(`Boolean(window.__gardenDownload)`, 4000);
  const downloadInfo = await js(`(() => { const d = window.__gardenDownload; HTMLAnchorElement.prototype.click = window.__origAnchorClick; delete window.__origAnchorClick; return d; })()`);
  check('导出按钮触发 PNG 下载且文件名带日期', Boolean(downloadInfo) && /^glow-garden-\d{8}-\d{4}\.png$/.test(downloadInfo.download) && downloadInfo.hrefHead === 'blob:', JSON.stringify(downloadInfo));

  // Long-press a fresh super bloom for the desktop showcase screenshot.
  const showX = Math.round(rect.x + rect.w * 0.78);
  const showY = Math.round(rect.y + rect.h * 0.9);
  await mouse('mouseMoved', showX, showY, 0);
  await mouse('mousePressed', showX, showY, 1);
  await sleep(700);
  await mouse('mouseReleased', showX, showY, 0);
  await sleep(420);
  await js(`window.scrollTo({ top: document.querySelector('.mod-garden-root').getBoundingClientRect().top + window.scrollY - 104, behavior: 'instant' }); true`);
  await sleep(120);
  await t.shot('garden-desktop.png');
  shotNames.push('garden-desktop.png');
  await sleep(900);

  /* ---------------------------------------------------------------------
     Static gradient background does not change garden surface
     --------------------------------------------------------------------- */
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

  // Persistence: leaving saves, re-entering restores layout & species; clear removes saved data.
  const beforeLeave = await snap();
  const beforeLeaveCount = beforeLeave.flowers.filter((f) => !f.fading).length;
  const beforeLeaveKinds = Object.entries(beforeLeave.kindCount).sort().map(([k, n]) => `${k}:${n}`).join(',');
  await js(`window.__oldGardenRoot = document.querySelector('.mod-garden-root'); true`);
  await t.goto('tools', 650);
  await waitFor(`!document.querySelector('.mod-garden-root')`, 6000);
  const cleaned = await js(`({
    hook: typeof window.__oldGardenRoot?.__garden,
    inDom: document.contains(window.__oldGardenRoot),
    liveClass: document.documentElement.classList.contains('garden-route-live'),
    saved: Boolean(localStorage.getItem('glow-garden:v2'))
  })`);
  check('离开路由后清理调试钩子、移除悬浮鲸鱼避让类，并保存花园存档',
    cleaned.hook === 'undefined' && cleaned.inDom === false && cleaned.liveClass === false && cleaned.saved === true,
    JSON.stringify(cleaned));
  await js(`delete window.__oldGardenRoot; true`);

  await openGarden({ fresh: false, settle: 420 });
  const restored = await snap();
  const restoredKinds = Object.entries(restored.kindCount).sort().map(([k, n]) => `${k}:${n}`).join(',');
  check('本地存档：刷新 / 重新进入后恢复花朵数量、品种与完全开放状态',
    restored.flowers.length === beforeLeaveCount
      && restoredKinds === beforeLeaveKinds
      && restored.flowers.every((flower) => flower.bloom === 1 && flower.grow >= 0.99 && flower.pop === 1),
    JSON.stringify({ expected: beforeLeaveCount, got: restored.flowers.length, restoredKinds, beforeLeaveKinds }));

  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await sleep(40);
  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await waitNoFlowers(6000);
  await sleep(260);
  const storageAfterClear = await js(`({ saved: localStorage.getItem('glow-garden:v2'), n: document.querySelector('.mod-garden-root').__garden.snapshot().flowers.length })`);
  check('清空花园后同步清除本地存档（重置花园）', storageAfterClear.saved === null && storageAfterClear.n === 0, JSON.stringify(storageAfterClear));

  /* ---------------------------------------------------------------------
     Mobile one-screen matrix
     --------------------------------------------------------------------- */
  const mobileViewports = [
    [390, 844], [390, 722], [380, 682], [375, 667], [360, 640], [320, 568]
  ];
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  for (const [vw, vh] of mobileViewports) {
    await t.setViewport(vw, vh, { mobile: true, touch: true, dpr: 2 });
    await freshViaTools({ fresh: true });
    await sleep(160);
    const layout = await js(`(() => {
      const root = document.querySelector('.mod-garden-root');
      const header = document.querySelector('.site-header');
      const canvas = root.querySelector('.mod-garden-canvas');
      const clear = root.querySelector('[data-garden-clear]');
      const count = root.querySelector('.mod-garden-count');
      const hint = root.querySelector('.mod-garden-hint');
      const kicker = root.querySelector('.mod-garden-kicker');
      const whisper = document.querySelector('.mod-garden-whisper');
      const footer = document.querySelector('.mod-garden-footer');
      const sound = document.querySelector('[data-garden-sound]');
      const exp = document.querySelector('[data-garden-export]');
      const rr = root.getBoundingClientRect();
      const hr = header ? header.getBoundingClientRect() : { bottom: 0 };
      const wr = whisper.getBoundingClientRect();
      const fr = footer.getBoundingClientRect();
      const cr = clear.getBoundingClientRect();
      const nr = count.getBoundingClientRect();
      const sr = sound.getBoundingClientRect();
      const er = exp.getBoundingClientRect();
      const ir = hint.getBoundingClientRect();
      const kr = kicker.getBoundingClientRect();
      const rects = [clear, count, hint, kicker].map((el) => el.getBoundingClientRect());
      return {
        root: { top: rr.top, bottom: rr.bottom, left: rr.left, right: rr.right, w: rr.width, h: rr.height, clientW: root.clientWidth, clientH: root.clientHeight },
        whisper: { top: wr.top, bottom: wr.bottom, left: wr.left, right: wr.right, h: wr.height },
        footer: { top: fr.top, bottom: fr.bottom, left: fr.left, right: fr.right, h: fr.height },
        whisperText: whisper.textContent.trim(),
        headerBottom: hr.bottom,
        clearH: cr.height, countH: nr.height, soundH: sr.height, exportH: er.height,
        soundIn: sr.left >= -0.5 && sr.right <= innerWidth + 0.5 && sr.bottom <= innerHeight + 1,
        exportIn: er.left >= -0.5 && er.right <= innerWidth + 0.5 && er.bottom <= innerHeight + 1,
        clearIn: cr.left >= rr.left - 0.5 && cr.right <= rr.right + 0.5 && cr.top >= rr.top - 0.5 && cr.bottom <= rr.bottom + 0.5,
        countIn: nr.left >= rr.left - 0.5 && nr.right <= rr.right + 0.5 && nr.top >= rr.top - 0.5,
        allIn: rects.every((r) => r.left >= rr.left - 0.5 && r.right <= rr.right + 0.5),
        hintSingleLine: ir.height <= 22,
        kickerSingleLine: kr.height <= 22,
        topHudH: Math.max(cr.bottom, ir.bottom, nr.bottom, kr.bottom) - rr.top,
        scrollW: document.documentElement.scrollWidth,
        innerW: innerWidth,
        innerH: innerHeight,
        canvasBacking: { w: canvas.width, h: canvas.height },
        dpr: devicePixelRatio,
        bottomHud: Boolean(root.querySelector('.mod-garden-hud--bottom'))
      };
    })()`);
    check(`手机 ${vw}×${vh}：自动贴齐吸顶导航、舞台+单条 HUD 收进一屏、按钮 ≥44px、无横向溢出`,
      layout.root.top >= layout.headerBottom - 0.5
        && layout.root.top <= layout.headerBottom + 8
        && layout.whisper.h >= 24 && layout.whisper.top >= layout.root.bottom - 0.5
        && layout.footer.bottom <= layout.innerH + 1 && layout.footer.bottom >= layout.innerH - 12
        && layout.footer.left >= -0.5 && layout.footer.right <= layout.innerW + 0.5
        && layout.root.h >= layout.innerH - layout.headerBottom - 74
        && layout.root.w <= vw && layout.root.left >= -0.5 && layout.root.right <= vw + 0.5
        && layout.whisper.left >= -0.5 && layout.whisper.right <= vw + 0.5
        && layout.scrollW <= layout.innerW + 1
        && layout.clearH >= 44 && layout.countH >= 44 && layout.soundH >= 44 && layout.exportH >= 44
        && layout.clearIn && layout.countIn && layout.allIn && layout.soundIn && layout.exportIn
        && layout.hintSingleLine && layout.kickerSingleLine && layout.topHudH <= 72
        && !layout.bottomHud
        && Math.abs(layout.canvasBacking.w - Math.round(layout.root.clientW * Math.min(layout.dpr, 2))) <= 2,
      JSON.stringify(layout));
  }

  /* ---------------------------------------------------------------------
     Mobile touch: tap, drag, double-tap, click flower, 390 showcase screenshot
     --------------------------------------------------------------------- */
  await t.setViewport(390, 844, { mobile: true, touch: true, dpr: 2 });
  await freshViaTools({ fresh: true });
  await sleep(160);
  const mrect = await js(`(() => { const r = document.querySelector('.mod-garden-root').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const tapX = Math.round(mrect.x + mrect.w * 0.5);
  const tapY = Math.round(mrect.y + mrect.h * 0.86);
  await t.tapPoint(tapX, tapY, 45);
  await sleep(90);
  const touchTap = await snap();
  check('手机触摸点击下方土地种下一朵花并出现土壤粒子',
    touchTap.plantedCount === 1 && touchTap.flowers.length === 1
      && touchTap.flowers[0].targetHeight >= touchTap.flowers[0].maxHeight * 0.58 - 0.01
      && touchTap.particlesActive > 0,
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
  check('手机触摸拖动可调高并弯曲且不超过 20°，松手保持目标并回弹',
    tf.targetHeight > tf.maxHeight * 0.35 && tf.targetBend > 0.06 && tf.bendDeg <= 20.01
      && Math.abs(trf.targetHeight - tf.targetHeight) <= 0.01 && Math.abs(trf.targetBend - tf.targetBend) <= 0.001
      && Math.abs(trf.nod) > 0.05,
    JSON.stringify({ tf, trf }));

  const dtX = Math.round(mrect.x + mrect.w * 0.68);
  const dtY = Math.round(mrect.y + mrect.h * 0.86);
  const beforeTapDouble = await snap();
  await t.tapPoint(dtX, dtY, 28);
  await sleep(70);
  await t.tapPoint(dtX + 4, dtY + 3, 28);
  await sleep(140);
  const touchDouble = await snap();
  check('手机双点触发三连种',
    touchDouble.plantedCount === beforeTapDouble.plantedCount + 3
      && touchDouble.flowers.filter((flower) => flower.cluster && !flower.fading).length >= 3,
    JSON.stringify({ before: beforeTapDouble.plantedCount, after: touchDouble.plantedCount, cluster: touchDouble.flowers.filter((f) => f.cluster) }));

  await waitAllBloom(9000);
  // Tap the first bloom on touch: chime/shake without planting.
  const touchSnapshot = await snap();
  const touchFlower = touchSnapshot.flowers.find((flower) => !flower.fading && flower.bloom > 0.99);
  const touchRect = await js(`(() => { const r = document.querySelector('.mod-garden-canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const touchHead = headClientPoint(touchSnapshot, touchFlower, touchRect);
  const beforeTouchPoke = await snap();
  await t.tapPoint(Math.round(touchHead.x), Math.round(touchHead.y), 35);
  await sleep(80);
  const touchPoke = await snap();
  check('手机轻点已有花朵：摇晃提亮并触发风铃，不新增花朵',
    touchPoke.plantedCount === beforeTouchPoke.plantedCount && touchPoke.pokes === beforeTouchPoke.pokes + 1
      && touchPoke.flowers.find((f) => f.id === touchFlower.id).shake > 0.02,
    JSON.stringify({ pokes: touchPoke.pokes, before: beforeTouchPoke.pokes }));

  // Showcase screenshots on mobile 390 and 320, and landscape 844×390.
  async function plantShowcase(width, height, count) {
    await t.setViewport(width, height, { mobile: true, touch: true, dpr: 2 });
    await freshViaTools({ fresh: true });
    await sleep(180);
    const r = await js(`(() => { const b = document.querySelector('.mod-garden-root').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const positions = [];
    for (let i = 0; i < count; i += 1) {
      const fx = 0.14 + (i / Math.max(1, count - 1)) * 0.72;
      const fy = 0.83 + (i % 3) * 0.03;
      positions.push([Math.round(r.x + r.w * fx), Math.round(r.y + r.h * fy)]);
    }
    for (const [px, py] of positions) {
      await t.tapPoint(px, py, 34);
      await sleep(54);
    }
    await waitAllBloom(10000);
    await sleep(350);
    return snap();
  }

  const snap390 = await plantShowcase(390, 844, 7);
  await t.shot('garden-mobile-390.png');
  shotNames.push('garden-mobile-390.png');

  const snap320 = await plantShowcase(320, 568, 5);
  await t.shot('garden-mobile-320.png');
  shotNames.push('garden-mobile-320.png');

  const snapLandscape = await plantShowcase(844, 390, 8);
  await t.shot('garden-landscape-844.png');
  shotNames.push('garden-landscape-844.png');

  const landscape = await js(`(() => {
    const root = document.querySelector('.mod-garden-root');
    const header = document.querySelector('.site-header');
    const hint = root.querySelector('.mod-garden-hint');
    const whisper = document.querySelector('.mod-garden-whisper');
    const footer = document.querySelector('.mod-garden-footer');
    const sound = document.querySelector('[data-garden-sound]');
    const exp = document.querySelector('[data-garden-export]');
    const clear = root.querySelector('[data-garden-clear]');
    const count = root.querySelector('.mod-garden-count');
    const rr = root.getBoundingClientRect();
    const hr = header ? header.getBoundingClientRect() : { bottom: 0 };
    const wr = whisper.getBoundingClientRect();
    const fr = footer.getBoundingClientRect();
    const ir = hint.getBoundingClientRect();
    return {
      top: rr.top, bottom: rr.bottom, left: rr.left, right: rr.right, w: rr.width, h: rr.height,
      whisper: { top: wr.top, bottom: wr.bottom, h: wr.height },
      footer: { top: fr.top, bottom: fr.bottom, h: fr.height },
      headerBottom: hr.bottom, innerH: innerHeight, innerW: innerWidth,
      hintH: ir.height, hintDisplay: getComputedStyle(hint).display,
      scrollW: document.documentElement.scrollWidth,
      clearH: clear.getBoundingClientRect().height,
      countH: count.getBoundingClientRect().height,
      soundH: sound.getBoundingClientRect().height,
      exportH: exp.getBoundingClientRect().height,
      bottomHud: Boolean(root.querySelector('.mod-garden-hud--bottom'))
    };
  })()`);
  check('横屏 844×390：自动对齐、全宽矮舞台与单条 HUD 一屏完整，说明保持单行且按钮 ≥44px',
    landscape.top >= landscape.headerBottom - 0.5
      && landscape.top <= landscape.headerBottom + 8
      && landscape.whisper.h >= 24
      && landscape.whisper.top >= landscape.bottom - 0.5
      && landscape.footer.bottom <= landscape.innerH + 1
      && landscape.footer.bottom >= landscape.innerH - 12
      && landscape.w <= landscape.innerW && landscape.left >= -0.5 && landscape.right <= landscape.innerW + 0.5
      && landscape.hintDisplay !== 'none' && landscape.hintH <= 22
      && landscape.scrollW <= landscape.innerW + 1
      && landscape.clearH >= 44 && landscape.countH >= 44 && landscape.soundH >= 44 && landscape.exportH >= 44
      && !landscape.bottomHud
      && landscape.h >= 210,
    JSON.stringify(landscape));

  /* ---------------------------------------------------------------------
     Reduced motion
     --------------------------------------------------------------------- */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.setReducedMotion(true);
  await freshViaTools({ fresh: true });
  await sleep(180);
  await js(`window.scrollTo({ top: document.querySelector('.mod-garden-root').getBoundingClientRect().top + window.scrollY - 120, behavior: 'instant' }); true`);
  await sleep(180);
  const rmRect = await js(`(() => { const r = document.querySelector('.mod-garden-canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const rmX = Math.round(rmRect.x + rmRect.w * 0.5);
  const rmY = Math.round(rmRect.y + rmRect.h * 0.86);
  await clickAt(rmX, rmY, 35);
  await sleep(70);
  const reducedClick = await snap();
  const rf = reducedClick.flowers[0];
  check('减弱动效：点击松手直接落最终高度并完全开放、无粒子残留',
    reducedClick.reduced === true && rf
      && Math.abs(rf.height - rf.targetHeight) <= 0.01 && rf.bloom === 1 && rf.grow >= 0.999
      && rf.pop === 1 && reducedClick.particlesActive === 0,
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
  await sleep(35);
  const reducedArmed = await snap();
  await js(`document.querySelector('[data-garden-clear]').click(); true`);
  await sleep(35);
  const reducedClear = await snap();
  check('减弱动效：清空仍需二次确认，确认后直接移除无淡出残留',
    reducedArmed.clearArmed === true && reducedArmed.flowers.length > 0
      && reducedClear.flowers.length === 0 && reducedClear.plantedCount === 0,
    JSON.stringify({ armed: reducedArmed.clearArmed, armedCount: reducedArmed.flowers.length, clear: reducedClear.flowers.length }));

  await t.setReducedMotion(false);
  await sleep(80);

  // Leave route at the end and verify audio listeners/resources are released without errors.
  await t.goto('tools', 500);
  await sleep(180);
  check('微光花园全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  console.log('SHOTS ' + shotNames.join(', '));
  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);
