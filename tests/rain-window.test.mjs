/**
 * 雨窗解压（RAIN_WINDOW.EXE）专项回归：
 * 1. 静态契约：注册表 / 封面 / 无外链无音频文件 / 纯函数（设置清洗、合并半径、雨滴配对、雾气基准、计时）；
 * 2. 桌面：默认状态、场景三档、雨量三档、音效开关、共享滑块 420ms 过渡、侧栏与提示淡出；
 * 3. 手势互斥：拖动擦雾（慢回凝、可持续擦）、轻点敲窗、550ms 长按哈气（含 7px 内抖动容错）、
 *    超过阈值后取消长按且不再触发轻点、键盘空格兜底；
 * 4. 雨滴：下滑合并、面积守恒、对象池上限、调试合并；
 * 5. 专注模式：4s 自动收起 HUD、inert、首触只唤回不误敲窗 / 擦雾 / 长按、任意交互重置计时、手势中不隐藏；
 * 6. 存档：只存 scene / rain / sound，刷新恢复、损坏 / 局部非法字段回退默认、擦痕不落盘；
 * 7. 计时与可见性：本次听雨累加、切后台停表 / rAF 暂停 / 音频 suspend、回前台恢复；
 * 8. 减弱动效：关闭连续雨丝 / 闪电 / 车灯扫光、静态雨滴、无 rAF、手动交互照常、动态切换生效；
 * 9. 移动端与布局：375×667 / 390×844 / 320×568 / 844×390 一屏、无横向溢出、44px 触控、
 *    无滚动穿透、触控擦雾 / 点敲 / 长按互斥、右侧悬浮助手不遮挡控制条；
 * 10. 路由清理：SPA 离开后 rAF / 定时器 / 观察器 / AudioContext / 测试 hook 全部释放，回到页面可重新挂载；
 * 11. 验收截图：桌面三场景、擦雾、专注，手机多视口，减弱动效。
 * 运行：TEST_SHOTS_DIR=<dir> node tests/rain-window.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestSite } from './helpers/browser.mjs';
import {
  RAIN_WINDOW_CONFIG,
  DEFAULT_RAIN_SETTINGS,
  RAIN_SCENES,
  RAIN_LEVELS,
  sanitizeSettings,
  fogBaseFor,
  mergeRadius,
  findMergePair,
  formatClock,
  audioProfileFor
} from '../modules/tools/rain-window.js';
import { TOOLS } from '../data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const t = await launchTestSite({ name: 'rain-window' });
let code = 1;

try {
  const { js, check, waitFor, sleep } = t;

  /* ------------------------------ helpers ------------------------------ */

  const rootSel = 'document.querySelector(".mod-rw-root")';
  const snap = () => js(`${rootSel}.__rainWindow.snapshot()`);
  const fogAt = (rx, ry) => js(`${rootSel}.__rainWindow.fogAt(${rx}, ${ry})`);
  const clickSel = (selector) => js(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`);

  const waitRoot = async () => {
    const ok = await waitFor(`Boolean(document.querySelector('.mod-rw-root')?.__rainWindow) && document.querySelector('.mod-rw-root').dataset.rwReady === 'true'`, 9000, 70);
    await sleep(160);
    return ok;
  };

  async function resetAndOpen(route = 'tool/rain-window') {
    await t.goto('tools', 260);
    await js(`localStorage.removeItem('mod-rain-window-v1'); true`);
    await t.goto(route, 520);
    return waitRoot();
  }

  async function openWithStored(raw) {
    await t.goto('tools', 240);
    await js(`localStorage.setItem('mod-rain-window-v1', ${JSON.stringify(raw)}); true`);
    await t.goto('tool/rain-window', 520);
    return waitRoot();
  }

  const scrollStageIntoView = async () => {
    await js(`document.querySelector('.mod-rw-stage').scrollIntoView({ block: 'center', behavior: 'instant' }); true`);
    await sleep(220);
  };

  // 真实指针点击（带用户激活，用于 AudioContext 这类需要可信手势的按钮）
  async function realClick(selector, hold = 55) {
    const p = await js(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: r.width, h: r.height };
    })()`);
    if (!p) return false;
    await sleep(140);
    await mouseTap(p, hold);
    await sleep(120);
    return true;
  }

  const canvasRect = () => js(`(() => {
    const canvas = document.querySelector('.mod-rw-canvas');
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  })()`);

  const pt = (rect, rx, ry) => ({ x: Math.round(rect.x + rect.w * rx), y: Math.round(rect.y + rect.h * ry) });

  const mouseDown = (x, y) => t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  const mouseMove = (x, y) => t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
  const mouseUp = (x, y) => t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });

  async function mouseTap(p, hold = 65) {
    await mouseDown(p.x, p.y);
    await sleep(hold);
    await mouseUp(p.x, p.y);
    await sleep(80);
  }

  async function mouseDrag(a, b, steps = 10, gap = 12) {
    await mouseDown(a.x, a.y);
    await sleep(22);
    for (let i = 1; i <= steps; i += 1) {
      await mouseMove(Math.round(a.x + (b.x - a.x) * i / steps), Math.round(a.y + (b.y - a.y) * i / steps));
      await sleep(gap);
    }
    await mouseUp(b.x, b.y);
    await sleep(90);
  }

  async function touchTap(p, hold = 65) {
    await t.touch('touchStart', [{ x: p.x, y: p.y, id: 1 }]);
    await sleep(hold);
    await t.touch('touchEnd', []);
    await sleep(90);
  }

  async function touchDrag(a, b, steps = 10, gap = 15) {
    await t.touch('touchStart', [{ x: a.x, y: a.y, id: 1 }]);
    await sleep(24);
    for (let i = 1; i <= steps; i += 1) {
      await t.touch('touchMove', [{ x: Math.round(a.x + (b.x - a.x) * i / steps), y: Math.round(a.y + (b.y - a.y) * i / steps), id: 1 }]);
      await sleep(gap);
    }
    await t.touch('touchEnd', []);
    await sleep(90);
  }

  const keySpace = async () => {
    await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
    await sleep(40);
    await t.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
    await sleep(80);
  };

  const shot = async (name) => {
    await t.shot(name);
  };

  /* ====================================================================
     1. 静态契约与纯函数
     ==================================================================== */
  const toolMeta = TOOLS.find((item) => item.id === 'rain-window');
  const requiredFiles = [
    'modules/tools/rain-window.js',
    'modules/tools/rain-window.css',
    'assets/covers/rain-window.svg',
    'docs/rain-window.md',
    'tests/rain-window.test.mjs'
  ];
  const missingFiles = requiredFiles.filter((file) => !fs.existsSync(path.join(ROOT, file)));
  const moduleSource = fs.readFileSync(path.join(ROOT, 'modules/tools/rain-window.js'), 'utf8');
  const cssSource = fs.readFileSync(path.join(ROOT, 'modules/tools/rain-window.css'), 'utf8');
  const cssNoComments = cssSource.replace(/\/\*[\s\S]*?\*\//g, '');
  const coverSource = fs.readFileSync(path.join(ROOT, 'assets/covers/rain-window.svg'), 'utf8');
  const appSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

  check(
    '静态契约：工具箱第 7 件 rain-window 元数据 / 路由 / 封面 / 文件齐全，命令面板与注册表可自动继承',
    TOOLS.length === 7 && Boolean(toolMeta) && toolMeta.order === 7 && toolMeta.title === '雨窗解压'
      && toolMeta.status === 'available' && toolMeta.accent === '#8fd3ff'
      && toolMeta.cover === 'assets/covers/rain-window.svg'
      && toolMeta.summary.includes('擦') && toolMeta.tags.includes('Canvas 2D') && toolMeta.tags.includes('Web Audio')
      && /'rain-window':\s*\(\)\s*=>\s*import\('\.\/modules\/tools\/rain-window\.js'\)/.test(appSource)
      && /'rain-window':\s*'modules\/tools\/rain-window\.css'/.test(appSource)
      && coverSource.includes('viewBox="0 0 640 360"') && coverSource.includes('RAIN_WINDOW.EXE')
      && missingFiles.length === 0,
    JSON.stringify({ count: TOOLS.length, toolMeta, missingFiles })
  );

  const pureSettings = sanitizeSettings({ scene: 'warm', rain: 'storm', sound: false });
  const badSettings = sanitizeSettings({ scene: 'unknown', rain: 'hail', sound: 'loud', extra: 1 });
  const partialSettings = sanitizeSettings({ scene: 'mountain', rain: 123, sound: false });
  const defaultSettings = sanitizeSettings(null);
  const baseValues = [];
  for (const scene of Object.keys(RAIN_SCENES)) {
    baseValues.push(fogBaseFor(scene, 'drizzle'), fogBaseFor(scene, 'medium'), fogBaseFor(scene, 'storm'));
  }
  check(
    '纯函数：默认设置 / 非法字段逐项回退 / 版本固定 1；fogBase 恒在 0.55–0.94 且随雨量递增',
    defaultSettings.version === 1 && defaultSettings.scene === 'neon' && defaultSettings.rain === 'medium' && defaultSettings.sound === true
      && pureSettings.version === 1 && pureSettings.scene === 'warm' && pureSettings.rain === 'storm' && pureSettings.sound === false
      && badSettings.scene === 'neon' && badSettings.rain === 'medium' && badSettings.sound === true && !('extra' in badSettings)
      && partialSettings.scene === 'mountain' && partialSettings.rain === 'medium' && partialSettings.sound === false
      && baseValues.every((value) => value >= 0.55 && value <= 0.94)
      && Object.keys(RAIN_SCENES).every((scene) => fogBaseFor(scene, 'drizzle') < fogBaseFor(scene, 'medium') && fogBaseFor(scene, 'medium') < fogBaseFor(scene, 'storm')),
    JSON.stringify({ defaultSettings, pureSettings, badSettings, partialSettings, baseValues })
  );

  const closeDrops = [{ x: 100, y: 100, r: 6 }, { x: 108, y: 104, r: 8 }];
  const farDrops = [{ x: 100, y: 100, r: 4 }, { x: 160, y: 140, r: 4 }];
  check(
    '纯函数：合并半径面积守恒且封顶 15px；配对只命中相触雨滴；计时格式 MM:SS；配置默认参数符合规格',
    RAIN_WINDOW_CONFIG.moveThreshold >= 6 && RAIN_WINDOW_CONFIG.moveThreshold <= 8
      && RAIN_WINDOW_CONFIG.longPressMs === 550 && RAIN_WINDOW_CONFIG.focusIdleMs === 4000
      && RAIN_WINDOW_CONFIG.maxDpr === 2 && RAIN_WINDOW_CONFIG.fogCols === 80
      && RAIN_WINDOW_CONFIG.maxDrops <= 110 && RAIN_WINDOW_CONFIG.maxDropRadius === 15
      && Math.abs(mergeRadius(6, 8) - 10) < 1e-6 && mergeRadius(12, 12) === 15
      && JSON.stringify(findMergePair(closeDrops)) === '[0,1]' && findMergePair(farDrops) === null
      && formatClock(0) === '00:00' && formatClock(192000) === '03:12' && formatClock(59999) === '00:59',
    JSON.stringify({ config: RAIN_WINDOW_CONFIG, merge: [mergeRadius(6, 8), mergeRadius(12, 12)], close: findMergePair(closeDrops), far: findMergePair(farDrops), clocks: [formatClock(0), formatClock(192000), formatClock(59999)] })
  );

  const audioMixes = [];
  for (const scene of ['neon', 'warm', 'mountain']) {
    for (const rain of ['drizzle', 'medium', 'storm']) audioMixes.push({ scene, rain, mix: audioProfileFor(scene, rain, true) });
  }
  const mixNeon = (rain) => audioProfileFor('neon', rain, true);
  check(
    '音频混音配置：主增益 0.15–0.25 且关闭降到 0.0001；三场景滤波区分、三雨量只适度加厚不线性拉满；雨滴稀疏上限受控',
    audioMixes.every(({ mix }) => mix.master >= 0.15 && mix.master <= 0.25)
      && audioProfileFor('neon', 'medium', false).master <= 0.001
      && audioProfileFor('warm', 'medium', true).farCut < audioProfileFor('neon', 'medium', true).farCut
      && audioProfileFor('neon', 'medium', true).farCut < audioProfileFor('mountain', 'medium', true).farCut
      && audioProfileFor('mountain', 'medium', true).woodChance > 0
      && audioProfileFor('neon', 'medium', true).woodChance === 0
      && mixNeon('drizzle').farGain < mixNeon('medium').farGain && mixNeon('medium').farGain < mixNeon('storm').farGain
      && mixNeon('storm').farGain / mixNeon('medium').farGain < 1.25
      && mixNeon('drizzle').rumbleGain < mixNeon('medium').rumbleGain && mixNeon('medium').rumbleGain < mixNeon('storm').rumbleGain
      && mixNeon('drizzle').dropRate < mixNeon('medium').dropRate && mixNeon('medium').dropRate < mixNeon('storm').dropRate
      && mixNeon('drizzle').glassRate < mixNeon('medium').glassRate && mixNeon('medium').glassRate < mixNeon('storm').glassRate
      && audioMixes.every(({ mix }) => mix.dropMaxVoices <= 24 && mix.lfoDepth > 0 && mix.lfoDepth <= mix.farGain * 0.25)
      && audioProfileFor('mountain', 'medium', true).thunderPeak > audioProfileFor('neon', 'medium', true).thunderPeak
      && /AUDIO_MASTER_LEVEL = 0\.2/.test(moduleSource)
      && /createDynamicsCompressor/.test(moduleSource)
      && /fillSeamlessNoiseBuffer/.test(moduleSource)
      && /createDropletBuffer/.test(moduleSource)
      && !/type = 'highpass'/.test(moduleSource),
    JSON.stringify({ mixes: audioMixes.map(({ scene, rain, mix }) => ({ scene, rain, master: mix.master, farCut: mix.farCut, farGain: mix.farGain, rumbleGain: mix.rumbleGain, dropRate: mix.dropRate, glassRate: mix.glassRate, dropMaxVoices: mix.dropMaxVoices, thunderPeak: mix.thunderPeak, woodChance: mix.woodChance })), off: audioProfileFor('neon', 'medium', false).master })
  );

  const externalAssetPattern = /(?:src|href)\s*=\s*["']https?:|fetch\s*\(|XMLHttpRequest|new\s+Audio\s*\(|\.(?:mp3|wav|ogg|m4a)\b/;
  check(
    '全本地约束：模块 / 样式 / 封面无外部资源、无 fetch / Audio 文件；样式无 backdrop-filter；不使用全屏 getImageData',
    !externalAssetPattern.test(moduleSource) && !externalAssetPattern.test(cssNoComments)
      && !/(?:src|href)\s*=\s*["']https?:/.test(coverSource)
      && !/backdrop-filter/.test(cssNoComments)
      && !/getImageData/.test(moduleSource)
      && /state\.fogCtx\.putImageData\(image, 0, 0\)/.test(moduleSource)
      && !/\bctx\.putImageData\b/.test(moduleSource)
      && !/Three\.js|from\s+['"]three/.test(moduleSource),
    JSON.stringify({ external: externalAssetPattern.test(moduleSource), cssBackdrop: /backdrop-filter/.test(cssNoComments) })
  );

  /* ====================================================================
     2. 桌面初始状态 + 工具箱入口 + 命令面板
     ==================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('tools', 520);
  const toolCard = await js(`(() => {
    const cards = [...document.querySelectorAll('#tool-list .module-card')];
    const card = cards.find((item) => item.querySelector('a[href="#tool/rain-window"]'));
    if (!card) return { found: false, count: cards.length };
    return {
      found: true,
      count: cards.length,
      title: card.querySelector('.module-card__title')?.textContent || '',
      cover: card.querySelector('.module-card__img')?.getAttribute('src') || '',
      index: card.querySelector('.module-card__index')?.textContent || '',
      accent: card.style.getPropertyValue('--accent').trim()
    };
  })()`);
  check(
    '工具箱列表：第 7 张卡片为雨窗解压，封面 / 识别色 / 索引正确，共 7 件工具',
    toolCard.found && toolCard.count === 7 && toolCard.title === '雨窗解压'
      && toolCard.cover === 'assets/covers/rain-window.svg' && toolCard.index === 'TOOL_07' && toolCard.accent === '#8fd3ff',
    JSON.stringify(toolCard)
  );

  // 命令面板搜索自动继承
  await t.goto('portals', 520);
  const paletteOpened = await js(`(() => {
    const overlay = document.querySelector('[data-command-palette]');
    if (overlay && !overlay.hidden) return true;
    const button = [...document.querySelectorAll('[data-command-open]')].find((el) => el.offsetParent !== null);
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await waitFor(`!document.querySelector('[data-command-palette]').hidden`, 5000);
  await js(`(() => { const input = document.querySelector('[data-command-input]'); input.value = '雨窗'; input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(120);
  const paletteMatches = await js(`(() => [...document.querySelectorAll('.command-item')].slice(0, 8).map((item, index) => ({
    index,
    title: item.querySelector('.command-item__title')?.textContent || '',
    sub: item.querySelector('.command-item__subtitle')?.textContent || '',
    badge: item.querySelector('.command-item__badge')?.textContent || ''
  })))()`);
  const paletteHit = paletteMatches.find((item) => item.title.includes('雨窗解压'));
  let paletteRoute = '';
  if (paletteHit) {
    await js(`document.querySelectorAll('.command-item')[${paletteHit.index}].click(); true`);
    await waitFor(`location.hash === '#tool/rain-window'`, 4000, 80);
    await sleep(420);
    paletteRoute = await js(`location.hash`);
  }
  check(
    '命令面板搜索「雨窗」命中并点击后直达 #tool/rain-window',
    paletteOpened && Boolean(paletteHit) && paletteHit.badge === 'TOOL'
      && paletteHit.sub.includes('起雾玻璃')
      && paletteRoute === '#tool/rain-window',
    JSON.stringify({ paletteOpened, paletteHit, paletteMatches, paletteRoute })
  );
  // 关闭可能仍打开的浮层（点击后命令面板应已自动关闭）
  await sleep(120);

  await resetAndOpen();
  await scrollStageIntoView();
  const initial = await snap();
  const initialDom = await js(`(() => {
    const root = document.querySelector('.mod-rw-root');
    const sceneBtns = [...root.querySelectorAll('[data-rw-scene]')];
    const rainBtns = [...root.querySelectorAll('[data-rw-rain]')];
    const buttons = [...root.querySelectorAll('.mod-rw-seg__btn, .mod-rw-action')];
    const stage = root.querySelector('.mod-rw-stage');
    const canvas = root.querySelector('.mod-rw-canvas');
    const cs = getComputedStyle(stage);
    return {
      rootClass: root.className,
      sceneCount: sceneBtns.length,
      rainCount: rainBtns.length,
      sceneLabels: sceneBtns.map((b) => b.textContent.trim()),
      rainLabels: rainBtns.map((b) => b.textContent.trim()),
      buttonHeights: buttons.map((b) => Math.round(b.getBoundingClientRect().height)),
      buttonWidths: buttons.map((b) => Math.round(b.getBoundingClientRect().width)),
      minHeight: Math.min(...buttons.map((b) => b.getBoundingClientRect().height)),
      minWidth: Math.min(...buttons.map((b) => b.getBoundingClientRect().width)),
      stageTouchAction: cs.touchAction,
      canvasTouchAction: getComputedStyle(canvas).touchAction,
      canvasTabIndex: canvas.tabIndex,
      canvasLabel: canvas.getAttribute('aria-label') || '',
      sideVisible: getComputedStyle(root.querySelector('.mod-rw-side')).display !== 'none',
      sideScene: root.querySelector('[data-rw-side-scene]').textContent.trim(),
      hintText: root.querySelector('[data-rw-hint]').textContent.trim(),
      clockText: root.querySelector('[data-rw-clock]').textContent.trim(),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      indicatorDurations: [...root.querySelectorAll('.mod-rw-indicator')].map((el) => getComputedStyle(el).transitionDuration),
      indicatorReady: [...root.querySelectorAll('.mod-rw-indicator')].map((el) => el.classList.contains('is-ready')),
      stageW: stage.getBoundingClientRect().width,
      canvasW: canvas.getBoundingClientRect().width,
      dpr: window.devicePixelRatio,
      canvasPixels: [canvas.width, canvas.height],
      hudChrome: { borderTop: parseFloat(getComputedStyle(root.querySelector('[data-rw-hud]')).borderTopWidth) || 0, boxShadow: getComputedStyle(root.querySelector('[data-rw-hud]')).boxShadow },
      brand: root.querySelector('.mod-rw-brand')?.textContent.replace(/\\s+/g, ' ').trim() || '',
      kickerText: root.querySelector('.mod-rw-kicker')?.textContent.trim() || '',
      fieldLabels: [...root.querySelectorAll('.mod-rw-field__label')].map((el) => el.textContent.trim()),
      titleClipped: (() => { const el = root.querySelector('.mod-rw-title'); return el.scrollWidth > el.clientWidth + 1; })(),
      kickerClipped: (() => { const el = root.querySelector('.mod-rw-kicker'); return el.scrollWidth > el.clientWidth + 1; })(),
      actionBoxes: [...root.querySelectorAll('.mod-rw-action')].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })
    };
  })()`);
  check(
    '桌面初始：默认霓虹夜雨 / 中雨 / 音效开、音频未创建、rAF 运行、雾气网格与雨滴已在池上限内',
    initial.scene === 'neon' && initial.rain === 'medium' && initial.sound === true
      && initial.focusMode === false && initial.controlsHidden === false
      && initial.audioCreated === false && initial.audioState === 'none'
      && initial.rafActive === true && initial.reduced === false
      && initial.fogCols === 80 && initial.fogRows >= 28 && initial.fogBase === 0.74
      && initial.dropCount > 0 && initial.dropCount <= initial.maxDrops && initial.maxDrops === 76
      && initial.stored === null && initial.hudInert === false
      && initial.activeSceneBtn === 'neon' && initial.activeRainBtn === 'medium',
    JSON.stringify(initial)
  );
  check(
    '桌面版式：三场景 / 三雨量 / 音效 / 专注入口齐全，触控区 ≥44px，画布可聚焦、touch-action none，共享滑块时长 420ms',
    initialDom.sceneCount === 3 && initialDom.rainCount === 3
      && JSON.stringify(initialDom.sceneLabels) === JSON.stringify(['霓虹夜雨', '暖灯房间', '山雨木窗'])
      && JSON.stringify(initialDom.rainLabels) === JSON.stringify(['细雨', '中雨', '暴雨'])
      && initialDom.minHeight >= 44 && initialDom.minWidth >= 44
      && initialDom.stageTouchAction === 'none' && initialDom.canvasTouchAction === 'none'
      && initialDom.canvasTabIndex === 0 && initialDom.canvasLabel.includes('擦') && initialDom.canvasLabel.includes('敲窗') && initialDom.canvasLabel.includes('长按') && initialDom.canvasLabel.includes('呼出热气')
      && initialDom.sideVisible === true && initialDom.sideScene === '霓虹夜雨'
      && initialDom.hintText.includes('按住擦雾') && initialDom.clockText === '本次听雨 00:00'
      && initialDom.overflow <= 1
      && initialDom.indicatorDurations.every((value) => value.split(',').some((v) => Math.abs(parseFloat(v) - 0.42) < 0.011))
      && initialDom.indicatorReady.every(Boolean)
      && Math.abs(initialDom.canvasW - initialDom.stageW) <= 2.5
      && initialDom.canvasPixels[0] === Math.round(initial.canvasW * Math.min(initialDom.dpr, 2))
      && initialDom.canvasPixels[1] === Math.round(initial.canvasH * Math.min(initialDom.dpr, 2))
      && initialDom.hudChrome.borderTop === 0 && initialDom.hudChrome.boxShadow === 'none'
      && initialDom.brand === 'RAIN_WINDOW.EXE // 雨窗解压'
      && initialDom.kickerText === 'RAIN_WINDOW.EXE'
      && JSON.stringify(initialDom.fieldLabels) === JSON.stringify(['场景', '雨量'])
      && initialDom.titleClipped === false && initialDom.kickerClipped === false
      && initialDom.actionBoxes.every(([w, h]) => w === 44 && h === 44),
    JSON.stringify(initialDom)
  );

  await shot('desktop-neon.png');

  // ---------- 场景切换 + 共享滑块真实过渡 ----------
  const indicatorStart = await js(`getComputedStyle(document.querySelector('[data-rw-scene-indicator]')).transform`);
  await clickSel('[data-rw-scene="warm"]');
  await sleep(110);
  const indicatorMid = await js(`(() => {
    const el = document.querySelector('[data-rw-scene-indicator]');
    return { transform: getComputedStyle(el).transform, animations: el.getAnimations().length };
  })()`);
  await sleep(420);
  const indicatorEnd = await js(`(() => {
    const el = document.querySelector('[data-rw-scene-indicator]');
    const target = document.querySelector('[data-rw-scene="warm"]').getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return { transform: getComputedStyle(el).transform, dx: Math.abs((box.left + box.width / 2) - (target.left + target.width / 2)), dy: Math.abs((box.top + box.height / 2) - (target.top + target.height / 2)) };
  })()`);
  const warmSnap = await snap();
  check(
    '场景切换「暖灯房间」：状态 / 侧栏 / 存档 / 雾底色联动，共享滑块 420ms 真实滑行并落到目标按钮',
    warmSnap.scene === 'warm' && warmSnap.fogBase === 0.78 && warmSnap.activeSceneBtn === 'warm'
      && warmSnap.stored?.scene === 'warm'
      && (await js(`${rootSel}.querySelector('[data-rw-side-scene]').textContent.trim()`)) === '暖灯房间'
      && indicatorStart !== indicatorMid.transform
      && indicatorMid.animations >= 1
      && indicatorEnd.dx <= 1.5 && indicatorEnd.dy <= 1.5,
    JSON.stringify({ warmSnap: { scene: warmSnap.scene, fogBase: warmSnap.fogBase, stored: warmSnap.stored }, indicatorStart, indicatorMid, indicatorEnd })
  );
  await sleep(300);
  await shot('desktop-warm.png');

  await clickSel('[data-rw-scene="mountain"]');
  await sleep(520);
  const mountainSnap = await snap();
  const mountainLabels = await js(`({
    scene: ${rootSel}.querySelector('[data-rw-side-scene]').textContent.trim(),
    tip: ${rootSel}.querySelector('[data-rw-side-tip]').textContent.trim(),
    rootScene: ${rootSel}.dataset.scene,
    pressed: [...${rootSel}.querySelectorAll('[data-rw-scene]')].map((b) => b.getAttribute('aria-pressed'))
  })`);
  check(
    '场景切换「山雨木窗」：场景标签 / 提示 / data-scene / 按钮选中态 / 雾底色与存档同步',
    mountainSnap.scene === 'mountain' && mountainSnap.fogBase === 0.68
      && mountainSnap.stored?.scene === 'mountain'
      && mountainLabels.scene === '山雨木窗' && mountainLabels.rootScene === 'mountain'
      && mountainLabels.tip.includes('远雷')
      && JSON.stringify(mountainLabels.pressed) === JSON.stringify(['false', 'false', 'true'])
      && mountainSnap.rafActive === true && mountainSnap.dropCount > 0,
    JSON.stringify({ mountainSnap: { scene: mountainSnap.scene, fogBase: mountainSnap.fogBase, stored: mountainSnap.stored }, mountainLabels })
  );
  await sleep(300);
  await shot('desktop-mountain.png');

  await clickSel('[data-rw-scene="neon"]');
  await sleep(460);

  // ---------- 雨量三档 ----------
  const rainStates = [];
  for (const [rainId, expected] of [['drizzle', { cap: 44, base: 0.666 }], ['storm', { cap: 110, base: 0.7918 }], ['medium', { cap: 76, base: 0.74 }]]) {
    await clickSel(`[data-rw-rain="${rainId}"]`);
    await sleep(480);
    const s = await snap();
    const ui = await js(`({
      label: ${rootSel}.querySelector('[data-rw-side-rain]').textContent.trim(),
      pressed: [...${rootSel}.querySelectorAll('[data-rw-rain]')].map((b) => b.getAttribute('aria-pressed')),
      rootRain: ${rootSel}.dataset.rain
    })`);
    rainStates.push({ rainId, cap: s.maxDrops, base: Number(s.fogBase), dropCount: s.dropCount, storedRain: s.stored?.rain, label: ui.label, rootRain: ui.rootRain, pressed: ui.pressed });
  }
  const mediumRain = rainStates[2];
  check(
    '雨量三档：细雨 / 暴雨 / 中雨切换后上限 44 / 110 / 76、雾气基准与雨滴数量受控、按钮与存档同步',
    rainStates[0].cap === 44 && rainStates[0].rootRain === 'drizzle' && rainStates[0].storedRain === 'drizzle'
      && rainStates[0].dropCount <= 44 && rainStates[0].label.startsWith('细雨')
      && Math.abs(rainStates[0].base - 0.666) < 0.0005
      && rainStates[1].cap === 110 && rainStates[1].rootRain === 'storm' && rainStates[1].storedRain === 'storm'
      && rainStates[1].dropCount <= 110 && rainStates[1].label.startsWith('暴雨')
      && Math.abs(rainStates[1].base - 0.7918) < 0.0005
      && mediumRain.cap === 76 && mediumRain.rootRain === 'medium' && mediumRain.dropCount <= 76
      && rainStates.every((item) => JSON.stringify(item.pressed.filter((v) => v === 'true').length === 1))
      && JSON.stringify(mediumRain.pressed) === JSON.stringify(['false', 'true', 'false']),
    JSON.stringify(rainStates)
  );

  // 提示 3.2s 后淡出
  const hintFaded = await waitFor(`${rootSel}.__rainWindow.snapshot().hintFaded === true`, 4500, 120);
  const hintStyle = await js(`(() => { const el = ${rootSel}.querySelector('[data-rw-hint]'); const cs = getComputedStyle(el); return { opacity: cs.opacity, cls: el.className }; })()`);
  await sleep(260);
  const hintStyleAfter = await js(`getComputedStyle(${rootSel}.querySelector('[data-rw-hint]')).opacity`);
  check(
    '提示文案「按住擦雾 · 轻点敲窗 · 长按哈气」约 3.2s 后自动淡出且不拦操作',
    hintFaded && hintStyle.cls.includes('is-faded') && parseFloat(hintStyleAfter) === 0
      && (await js(`getComputedStyle(${rootSel}.querySelector('[data-rw-hint]')).pointerEvents`)) === 'none',
    JSON.stringify({ hintFaded, hintStyle, hintStyleAfter })
  );

  // ---------- 音效初始不创建 / 开关记忆 ----------
  await resetAndOpen();
  const freshAudio0 = await snap();
  await realClick('[data-rw-sound]');
  const soundOffSnap = await snap();
  const soundOffUi = await js(`({
    pressed: ${rootSel}.querySelector('[data-rw-sound]').getAttribute('aria-pressed'),
    label: ${rootSel}.querySelector('[data-rw-sound-label]').textContent.trim(),
    muteHidden: ${rootSel}.querySelector('.mod-rw-sound__mute').hasAttribute('hidden')
  })`);
  await realClick('[data-rw-sound]');
  await sleep(320);
  const soundOnSnap = await snap();
  const soundOnUi = await js(`({
    pressed: ${rootSel}.querySelector('[data-rw-sound]').getAttribute('aria-pressed'),
    label: ${rootSel}.querySelector('[data-rw-sound-label]').textContent.trim(),
    wavesHidden: ${rootSel}.querySelector('.mod-rw-sound__waves').hasAttribute('hidden'),
    muteHidden: ${rootSel}.querySelector('.mod-rw-sound__mute').hasAttribute('hidden')
  })`);
  check(
    '音效开关：首次打开不创建 AudioContext；关闭仅记录偏好且不创建，真实点击开启后 AudioContext 运行并记住设置',
    freshAudio0.audioCreated === false && freshAudio0.audioState === 'none'
      && soundOffSnap.sound === false && soundOffSnap.stored?.sound === false
      && soundOffSnap.audioCreated === false && soundOffUi.pressed === 'false' && soundOffUi.label === '音效 关'
      && soundOffUi.muteHidden === false
      && soundOnSnap.sound === true && soundOnSnap.stored?.sound === true
      && soundOnSnap.audioCreated === true && soundOnSnap.audioState === 'running'
      && soundOnUi.pressed === 'true' && soundOnUi.label === '音效 开'
      && soundOnUi.wavesHidden === false && soundOnUi.muteHidden === true,
    JSON.stringify({ freshAudio0: { created: freshAudio0.audioCreated, state: freshAudio0.audioState }, soundOffSnap: { sound: soundOffSnap.sound, audioCreated: soundOffSnap.audioCreated, stored: soundOffSnap.stored }, soundOffUi, soundOnSnap: { sound: soundOnSnap.sound, audioCreated: soundOnSnap.audioCreated, audioState: soundOnSnap.audioState, stored: soundOnSnap.stored }, soundOnUi })
  );

  /* ====================================================================
     3. 手势状态机（桌面真实指针）
     ==================================================================== */
  await resetAndOpen();
  await scrollStageIntoView();
  let rect = await canvasRect();
  const wipeStart = pt(rect, 0.28, 0.62);
  const wipeEnd = pt(rect, 0.72, 0.62);
  const wipeMid = pt(rect, 0.5, 0.62);
  const fogBeforeWipe = await fogAt(0.5, 0.62);
  await mouseDown(wipeStart.x, wipeStart.y);
  await sleep(20);
  for (let i = 1; i <= 6; i += 1) {
    await mouseMove(Math.round(wipeStart.x + (wipeEnd.x - wipeStart.x) * i / 12), wipeStart.y + Math.round((wipeMid.y - wipeStart.y) * 0));
    await sleep(14);
  }
  const duringWipe = await snap();
  const fogDuringWipe = await fogAt(0.5, 0.62);
  for (let i = 7; i <= 12; i += 1) {
    await mouseMove(Math.round(wipeStart.x + (wipeEnd.x - wipeStart.x) * i / 12), wipeEnd.y);
    await sleep(14);
  }
  await mouseUp(wipeEnd.x, wipeEnd.y);
  await sleep(120);
  const afterWipe = await snap();
  const fogWiped = await fogAt(0.5, 0.62);
  check(
    '拖动擦雾：按住位移进入 wipe、跟手清格（中心雾浓度明显下降）、松手不触发敲窗 / 长按',
    fogBeforeWipe >= 0.6 && duringWipe.gestureMode === 'wipe' && duringWipe.wipeCount === 1
      && fogDuringWipe < fogBeforeWipe - 0.2
      && afterWipe.gestureMode === 'idle' && afterWipe.wipeCount === 1
      && afterWipe.knockCount === 0 && afterWipe.breathCount === 0
      && fogWiped < fogBeforeWipe - 0.35 && afterWipe.strokeCount >= 10,
    JSON.stringify({ fogBeforeWipe, duringWipe: { mode: duringWipe.gestureMode, wipes: duringWipe.wipeCount, strokes: duringWipe.strokeCount }, fogDuringWipe, afterWipe: { mode: afterWipe.gestureMode, wipes: afterWipe.wipeCount, knocks: afterWipe.knockCount, breaths: afterWipe.breathCount, strokes: afterWipe.strokeCount }, fogWiped })
  );
  await shot('desktop-wiped.png');

  // 雾气慢回凝
  await sleep(1500);
  const fogRegen = await fogAt(0.5, 0.62);
  const regenSnap = await snap();
  check(
    '松手后雾气缓慢回凝：1.5s 后擦痕中心浓度回升但仍低于基准，可继续再擦',
    fogRegen > fogWiped + 0.02 && fogRegen < fogBeforeWipe - 0.02
      && regenSnap.strokeCount < afterWipe.strokeCount,
    JSON.stringify({ fogWiped, fogRegen, fogBeforeWipe, strokesBefore: afterWipe.strokeCount, strokesAfter: regenSnap.strokeCount })
  );

  // 可持续再擦
  await mouseDrag(pt(rect, 0.28, 0.62), pt(rect, 0.72, 0.62), 10, 12);
  await sleep(80);
  const rewipeSnap = await snap();
  check(
    '可持续擦：同一路径再次拖动会继续清雾并累计擦窗次数',
    rewipeSnap.wipeCount === 2 && rewipeSnap.knockCount === 0 && rewipeSnap.breathCount === 0 && (await fogAt(0.5, 0.62)) < fogBeforeWipe - 0.35,
    JSON.stringify({ wipeCount: rewipeSnap.wipeCount, fog: await fogAt(0.5, 0.62) })
  );

  // 轻点敲窗
  const tapPoint = pt(rect, 0.5, 0.4);
  const beforeTap = await snap();
  const fogTapBefore = await fogAt(0.5, 0.4);
  await mouseTap(tapPoint, 70);
  const tapSnap = await snap();
  check(
    '轻点敲窗：短按小位移触发 knockCount +1、出现水波与震落效果，不进入擦雾 / 哈气',
    tapSnap.knockCount === beforeTap.knockCount + 1
      && tapSnap.wipeCount === beforeTap.wipeCount
      && tapSnap.breathCount === beforeTap.breathCount
      && tapSnap.rippleCount >= 1 && tapSnap.gestureMode === 'idle'
      && Math.abs((await fogAt(0.5, 0.4)) - fogTapBefore) < 0.02,
    JSON.stringify({ before: { knock: beforeTap.knockCount, wipe: beforeTap.wipeCount, breath: beforeTap.breathCount }, after: { knock: tapSnap.knockCount, wipe: tapSnap.wipeCount, breath: tapSnap.breathCount, ripples: tapSnap.rippleCount, mode: tapSnap.gestureMode } })
  );

  // 长按哈气（含轻微抖动容错）
  const breathPoint = pt(rect, 0.56, 0.36);
  const fogBreathBefore = await fogAt(0.56, 0.36);
  const beforeBreath = await snap();
  await mouseDown(breathPoint.x, breathPoint.y);
  await sleep(170);
  await mouseMove(breathPoint.x + 3, breathPoint.y + 1);
  await sleep(150);
  await mouseMove(breathPoint.x + 1, breathPoint.y);
  const breathTriggered = await waitFor(`${rootSel}.__rainWindow.snapshot().gestureMode === 'breath'`, 700, 40);
  await sleep(120);
  const holdingBreath = await snap();
  const fogBreathHolding = await fogAt(0.56, 0.36);
  await mouseUp(breathPoint.x + 1, breathPoint.y);
  await sleep(140);
  const afterBreath = await snap();
  check(
    '长按 550ms 哈气（7px 内抖动容错）：进入 breath、雾气变厚、不擦出线、松手不触发敲窗',
    breathTriggered && holdingBreath.gestureMode === 'breath'
      && holdingBreath.breathCount === beforeBreath.breathCount + 1
      && holdingBreath.wipeCount === beforeBreath.wipeCount
      && fogBreathHolding > fogBreathBefore + 0.12
      && afterBreath.gestureMode === 'idle' && afterBreath.knockCount === beforeBreath.knockCount
      && afterBreath.wipeCount === beforeBreath.wipeCount && afterBreath.breathCount === holdingBreath.breathCount,
    JSON.stringify({ breathTriggered, fogBreathBefore, fogBreathHolding, holding: { mode: holdingBreath.gestureMode, breaths: holdingBreath.breathCount, wipes: holdingBreath.wipeCount, knocks: holdingBreath.knockCount }, after: { mode: afterBreath.gestureMode, breaths: afterBreath.breathCount, wipes: afterBreath.wipeCount, knocks: afterBreath.knockCount } })
  );

  // 超过阈值取消长按：按住后移动 12px → wipe，持续按住也不触发 breath；松手不触发敲窗
  const cancelStart = pt(rect, 0.38, 0.52);
  const beforeCancel = await snap();
  await mouseDown(cancelStart.x, cancelStart.y);
  await sleep(30);
  await mouseMove(cancelStart.x + 6, cancelStart.y);
  await sleep(18);
  await mouseMove(cancelStart.x + 13, cancelStart.y + 2);
  await sleep(50);
  const cancelMode = await snap();
  await sleep(680);
  const cancelHold = await snap();
  await mouseUp(cancelStart.x + 22, cancelStart.y + 2);
  await sleep(90);
  const cancelAfter = await snap();
  check(
    '互斥：位移超过 7px 立即进入擦窗并取消长按；继续按住 680ms 也不会哈气；松手不补发敲窗',
    cancelMode.gestureMode === 'wipe' && cancelMode.wipeCount === beforeCancel.wipeCount + 1
      && cancelHold.gestureMode === 'wipe' && cancelHold.breathCount === beforeCancel.breathCount
      && cancelHold.knockCount === beforeCancel.knockCount
      && cancelAfter.gestureMode === 'idle' && cancelAfter.knockCount === beforeCancel.knockCount
      && cancelAfter.breathCount === beforeCancel.breathCount,
    JSON.stringify({ before: { wipe: beforeCancel.wipeCount, breath: beforeCancel.breathCount, knock: beforeCancel.knockCount }, cancelMode: { mode: cancelMode.gestureMode, wipe: cancelMode.wipeCount }, cancelHold: { mode: cancelHold.gestureMode, breath: cancelHold.breathCount, knock: cancelHold.knockCount }, cancelAfter: { mode: cancelAfter.gestureMode, knock: cancelAfter.knockCount } })
  );

  // 键盘兜底：画布聚焦后空格 / 回车敲窗
  await js(`${rootSel}.querySelector('.mod-rw-canvas').focus(); true`);
  const beforeKey = await snap();
  await keySpace();
  const afterKey = await snap();
  check(
    '键盘兜底：聚焦画布后按空格触发敲窗且不误触其他手势',
    afterKey.knockCount === beforeKey.knockCount + 1 && afterKey.wipeCount === beforeKey.wipeCount && afterKey.breathCount === beforeKey.breathCount,
    JSON.stringify({ before: { knock: beforeKey.knockCount, wipe: beforeKey.wipeCount }, after: { knock: afterKey.knockCount, wipe: afterKey.wipeCount, breath: afterKey.breathCount } })
  );

  /* ====================================================================
     4. 雨滴合并 / 上限 / 对象池
     ==================================================================== */
  await resetAndOpen();
  await scrollStageIntoView();
  const beforeMerge = await snap();
  const mergeResult = await js(`(() => {
    const rw = ${rootSel}.__rainWindow;
    const a = rw.debugAddDrop(0.5, 0.5, 7, false);
    const b = rw.debugAddDrop(0.502, 0.502, 5, false);
    const merged = rw.debugMerge();
    const s = rw.snapshot();
    let added = 0;
    for (let i = 0; i < 220; i += 1) if (rw.debugAddDrop(0.1 + (i % 40) * 0.02, 0.2 + (i % 17) * 0.04, 4, false)) added += 1;
    const s2 = rw.snapshot();
    return { a, b, merged, s, added, s2 };
  })()`);
  check(
    '雨滴：两滴相触发合并（debugMerge ≥1、合并计数增加、面积守恒后半径 ≥ 原半径），对象池 / 雨滴总数不超过档位上限',
    mergeResult.a && mergeResult.b && mergeResult.merged >= 1
      && mergeResult.s.mergedCount > beforeMerge.mergedCount
      && mergeResult.s.dropCount <= mergeResult.s.maxDrops && mergeResult.s.maxDrops === 76
      && mergeResult.s2.dropCount <= mergeResult.s2.maxDrops
      && mergeResult.added <= 76,
    JSON.stringify({ before: beforeMerge.mergedCount, merged: mergeResult.merged, count: mergeResult.s.dropCount, maxDrops: mergeResult.s.maxDrops, added: mergeResult.added, count2: mergeResult.s2.dropCount, max2: mergeResult.s2.maxDrops })
  );

  const mergeSim = await js(`(() => {
    const rw = ${rootSel}.__rainWindow;
    let maxSeen = 0;
    const start = rw.snapshot().mergedCount;
    return new Promise((resolve) => {
      let frames = 0;
      const tick = () => {
        const s = rw.snapshot();
        maxSeen = Math.max(maxSeen, s.dropCount);
        frames += 1;
        if (frames > 18) resolve({ maxSeen, start, end: s.mergedCount, dropCount: s.dropCount, maxDrops: s.maxDrops });
        else setTimeout(tick, 120);
      };
      tick();
    });
  })()`);
  check(
    '雨滴持续下滑 / 合并：2s 实时运行内雨滴数始终 ≤ 上限，出现合并（或保持池上限内）',
    mergeSim.maxSeen <= mergeSim.maxDrops && mergeSim.dropCount <= mergeSim.maxDrops && mergeSim.end >= mergeSim.start,
    JSON.stringify(mergeSim)
  );

  /* ====================================================================
     5. 专注模式
     ==================================================================== */
  await resetAndOpen();
  await scrollStageIntoView();
  rect = await canvasRect();
  await clickSel('[data-rw-focus]');
  await sleep(180);
  const focusOn = await snap();
  const focusUiOn = await js(`({
    rootFocus: ${rootSel}.dataset.focus,
    pressed: ${rootSel}.querySelector('[data-rw-focus]').getAttribute('aria-pressed'),
    hudInert: ${rootSel}.querySelector('[data-rw-hud]').hasAttribute('inert'),
    hudOpacity: getComputedStyle(${rootSel}.querySelector('[data-rw-hud]')).opacity,
    clockVisible: getComputedStyle(${rootSel}.querySelector('[data-rw-clock]')).visibility
  })`);
  const focusHidden = await waitFor(`${rootSel}.__rainWindow.snapshot().controlsHidden === true`, 5200, 100);
  await sleep(320);
  const hiddenSnap = await snap();
  const hiddenUi = await js(`({
    inert: ${rootSel}.querySelector('[data-rw-hud]').hasAttribute('inert'),
    ariaHidden: ${rootSel}.querySelector('[data-rw-hud]').getAttribute('aria-hidden'),
    hudOpacity: getComputedStyle(${rootSel}.querySelector('[data-rw-hud]')).opacity,
    hudVisibility: getComputedStyle(${rootSel}.querySelector('[data-rw-hud]')).visibility,
    hudPointer: getComputedStyle(${rootSel}.querySelector('[data-rw-hud]')).pointerEvents,
    sideVisibility: getComputedStyle(${rootSel}.querySelector('.mod-rw-side')).visibility,
    clockVisibility: getComputedStyle(${rootSel}.querySelector('[data-rw-clock]')).visibility,
    hintVisibility: getComputedStyle(${rootSel}.querySelector('[data-rw-hint]')).visibility,
    focusLabel: ${rootSel}.querySelector('[data-rw-focus-label]').textContent.trim()
  })`);
  check(
    '专注模式：开启后约 4s 无操作自动收起 HUD / 侧栏 / 计时，HUD inert 且不可点击',
    focusUiOn.rootFocus === 'on' && focusUiOn.pressed === 'true' && focusOn.focusMode === true && focusOn.controlsHidden === false
      && focusHidden && hiddenSnap.controlsHidden === true
      && hiddenUi.inert && hiddenUi.ariaHidden === 'true'
      && parseFloat(hiddenUi.hudOpacity) === 0 && hiddenUi.hudVisibility === 'hidden' && hiddenUi.hudPointer === 'none'
      && hiddenUi.sideVisibility === 'hidden' && hiddenUi.clockVisibility === 'hidden' && hiddenUi.hintVisibility === 'hidden'
      && hiddenUi.focusLabel === '唤回',
    JSON.stringify({ focusOn: { focus: focusOn.focusMode, hidden: focusOn.controlsHidden }, focusHidden, hiddenSnap: { hidden: hiddenSnap.controlsHidden }, hiddenUi })
  );
  await shot('desktop-focus-hidden.png');

  // 首触只唤回 UI，不误敲窗 / 擦雾 / 长按
  const beforeRestore = await snap();
  const fogRestoreBefore = await fogAt(0.5, 0.42);
  const restoreTap = pt(rect, 0.5, 0.42);
  await mouseDown(restoreTap.x, restoreTap.y);
  await sleep(70);
  const duringRestoreHold = await snap();
  await mouseUp(restoreTap.x, restoreTap.y);
  await sleep(260);
  const afterRestore = await snap();
  const restoreUi = await js(`({
    inert: ${rootSel}.querySelector('[data-rw-hud]').hasAttribute('inert'),
    hudOpacity: getComputedStyle(${rootSel}.querySelector('[data-rw-hud]')).opacity,
    visibility: getComputedStyle(${rootSel}.querySelector('[data-rw-hud]')).visibility,
    focusLabel: ${rootSel}.querySelector('[data-rw-focus-label]').textContent.trim(),
    clockVisible: getComputedStyle(${rootSel}.querySelector('[data-rw-clock]')).visibility
  })`);
  const fogRestoreAfter = await fogAt(0.5, 0.42);
  check(
    '专注首触：只唤回 HUD（退出 inert / 可见），整个指针序列被吞掉，不敲窗、不擦雾、不触发长按',
    duringRestoreHold.gestureMode === 'idle' && duringRestoreHold.controlsHidden === false
      && afterRestore.controlsHidden === false && afterRestore.focusMode === true
      && afterRestore.knockCount === beforeRestore.knockCount
      && afterRestore.wipeCount === beforeRestore.wipeCount
      && afterRestore.breathCount === beforeRestore.breathCount
      && Math.abs(fogRestoreAfter - fogRestoreBefore) < 0.01
      && !restoreUi.inert && parseFloat(restoreUi.hudOpacity) > 0.9 && restoreUi.visibility === 'visible'
      && restoreUi.focusLabel === '专注中' && restoreUi.clockVisible === 'visible',
    JSON.stringify({ before: { knock: beforeRestore.knockCount, wipe: beforeRestore.wipeCount, breath: beforeRestore.breathCount, fog: fogRestoreBefore }, hold: { mode: duringRestoreHold.gestureMode, hidden: duringRestoreHold.controlsHidden }, after: { knock: afterRestore.knockCount, wipe: afterRestore.wipeCount, breath: afterRestore.breathCount, fog: fogRestoreAfter, hidden: afterRestore.controlsHidden }, restoreUi })
  );

  // 唤回后的下一次交互正常生效，并且交互重置自动隐藏计时
  const beforeSecondTap = await snap();
  await mouseTap(pt(rect, 0.5, 0.42), 70);
  const afterSecondTap = await snap();
  // 等待 2.6s 后再次交互，再等 2.1s 应该仍可见（总 4.7s 但距上次交互 2.1s）
  await sleep(2500);
  const beforeResetTap = await snap();
  await mouseTap(pt(rect, 0.45, 0.45), 65);
  await sleep(2100);
  const midTimerSnap = await snap();
  // 手势进行中不自动隐藏：第三次交互后按住不动直到超过 4s（长按已触发 breath）
  const holdPoint = pt(rect, 0.55, 0.5);
  await mouseDown(holdPoint.x, holdPoint.y);
  await sleep(3900);
  const midHoldSnap = await snap();
  await sleep(600);
  const lateHoldSnap = await snap();
  await mouseUp(holdPoint.x, holdPoint.y);
  await sleep(140);
  const afterHoldSnap = await snap();
  const hiddenAgain = await waitFor(`${rootSel}.__rainWindow.snapshot().controlsHidden === true`, 4800, 100);
  check(
    '专注模式计时：唤回后交互照常、任意交互重置 4s 计时、手势进行中不自动隐藏，松手后重新计时再收起',
    afterSecondTap.knockCount === beforeSecondTap.knockCount + 1
      && beforeResetTap.controlsHidden === false
      && midTimerSnap.controlsHidden === false
      && midHoldSnap.controlsHidden === false && lateHoldSnap.controlsHidden === false
      && lateHoldSnap.gestureMode === 'breath'
      && afterHoldSnap.gestureMode === 'idle' && afterHoldSnap.controlsHidden === false
      && hiddenAgain === true,
    JSON.stringify({ secondTapKnock: [beforeSecondTap.knockCount, afterSecondTap.knockCount], beforeResetHidden: beforeResetTap.controlsHidden, midTimerHidden: midTimerSnap.controlsHidden, midHold: { hidden: midHoldSnap.controlsHidden, mode: midHoldSnap.gestureMode }, lateHold: { hidden: lateHoldSnap.controlsHidden, mode: lateHoldSnap.gestureMode }, afterHold: { hidden: afterHoldSnap.controlsHidden, mode: afterHoldSnap.gestureMode }, hiddenAgain })
  );

  // 退出专注模式恢复常态
  await mouseTap(pt(rect, 0.5, 0.42), 65); // 唤回
  await sleep(200);
  await clickSel('[data-rw-focus]');
  await sleep(150);
  const focusOff = await snap();
  check(
    '退出专注模式：控制条保持显示、focusMode / aria-pressed 复位，不再自动收起',
    focusOff.focusMode === false && focusOff.controlsHidden === false
      && (await js(`${rootSel}.querySelector('[data-rw-focus]').getAttribute('aria-pressed')`)) === 'false',
    JSON.stringify({ focus: focusOff.focusMode, hidden: focusOff.controlsHidden })
  );

  /* ====================================================================
     6. 存档 / 损坏兜底
     ==================================================================== */
  await resetAndOpen();
  await scrollStageIntoView();
  await clickSel('[data-rw-scene="mountain"]');
  await sleep(430);
  await clickSel('[data-rw-rain="storm"]');
  await sleep(430);
  await clickSel('[data-rw-sound]');
  await sleep(180);
  rect = await canvasRect();
  await mouseDrag(pt(rect, 0.3, 0.58), pt(rect, 0.7, 0.6), 8, 12);
  const storedAfterChange = await js(`localStorage.getItem('mod-rain-window-v1')`);
  const storedObj = JSON.parse(storedAfterChange);
  await t.goto('tool/rain-window', 620);
  await waitRoot();
  const restored = await snap();
  const restoredUi = await js(`({
    scenePressed: [...${rootSel}.querySelectorAll('[data-rw-scene]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.rwScene),
    rainPressed: [...${rootSel}.querySelectorAll('[data-rw-rain]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.rwRain),
    soundPressed: ${rootSel}.querySelector('[data-rw-sound]').getAttribute('aria-pressed')
  })`);
  // 音效关闭时交互也不应创建 AudioContext
  await scrollStageIntoView();
  rect = await canvasRect();
  await mouseTap(pt(rect, 0.5, 0.45), 60);
  const restoredAfterTap = await snap();
  check(
    '存档恢复：仅保存 {version,scene,rain,sound} 四项，擦痕不落盘；刷新后山雨木窗 / 暴雨 / 静音全部恢复，按钮与侧栏同步，计时从 00:00 重新开始',
    storedAfterChange !== null && JSON.stringify(Object.keys(storedObj).sort()) === JSON.stringify(['rain', 'scene', 'sound', 'version'])
      && storedObj.version === 1 && storedObj.scene === 'mountain' && storedObj.rain === 'storm' && storedObj.sound === false
      && !storedAfterChange.includes('fog') && !storedAfterChange.includes('stroke') && !storedAfterChange.includes('wipe')
      && restored.scene === 'mountain' && restored.rain === 'storm' && restored.sound === false
      && Math.abs(restored.fogBase - 0.7276) < 0.005
      && restored.audioCreated === false && restored.listeningMs < 400
      && restored.dropCount <= 110 && restored.dropCount > 0
      && restored.hintFaded === false
      && JSON.stringify(restoredUi.scenePressed) === JSON.stringify(['mountain'])
      && JSON.stringify(restoredUi.rainPressed) === JSON.stringify(['storm'])
      && restoredUi.soundPressed === 'false'
      && (await js(`${rootSel}.querySelector('[data-rw-side-scene]').textContent.trim()`)) === '山雨木窗'
      && restoredAfterTap.audioCreated === false && restoredAfterTap.sound === false
      && restoredAfterTap.knockCount >= 1,
    JSON.stringify({ storedRaw: storedAfterChange, storedKeys: Object.keys(storedObj), restored: { scene: restored.scene, rain: restored.rain, sound: restored.sound, fogBase: restored.fogBase, audio: restored.audioCreated, ms: restored.listeningMs, drops: restored.dropCount, maxDrops: restored.maxDrops, hintFaded: restored.hintFaded }, restoredUi, afterTap: { audio: restoredAfterTap.audioCreated, sound: restoredAfterTap.sound, knock: restoredAfterTap.knockCount } })
  );

  // 损坏 JSON / 局部非法字段兜底
  await t.goto('tools', 240);
  await js(`localStorage.setItem('mod-rain-window-v1', '{bad json'); true`);
  await t.goto('tool/rain-window', 520);
  await waitRoot();
  const corruptSnap = await snap();
  const corruptStored = await js(`localStorage.getItem('mod-rain-window-v1')`);
  await openWithStored(JSON.stringify({ scene: 'warm', rain: 'meteor', sound: 'loud', version: 9 }));
  const partialSnap = await snap();
  check(
    '存档兜底：损坏 JSON 回退默认（霓虹夜雨 / 中雨 / 音效开）且不报错、不改写坏存档；局部非法字段逐项回退并保留合法 scene',
    corruptSnap.scene === 'neon' && corruptSnap.rain === 'medium' && corruptSnap.sound === true
      && corruptSnap.audioCreated === false && corruptSnap.rafActive === true && corruptStored === '{bad json'
      && partialSnap.scene === 'warm' && partialSnap.rain === 'medium' && partialSnap.sound === true
      && partialSnap.fogBase === 0.78 && partialSnap.audioCreated === false,
    JSON.stringify({ corruptSnap: { scene: corruptSnap.scene, rain: corruptSnap.rain, sound: corruptSnap.sound, audio: corruptSnap.audioCreated }, corruptStored, partialSnap: { scene: partialSnap.scene, rain: partialSnap.rain, sound: partialSnap.sound, fogBase: partialSnap.fogBase } })
  );

  /* ====================================================================
     7. 计时 / 可见性 / 音频暂停
     ==================================================================== */
  await resetAndOpen();
  await scrollStageIntoView();
  rect = await canvasRect();
  await mouseTap(pt(rect, 0.5, 0.45), 65); // 用户手势创建音频
  await sleep(340);
  const runningAudio = await snap();
  await sleep(1300);
  const timed = await snap();
  const clockDom = await js(`${rootSel}.querySelector('[data-rw-clock]').textContent.trim()`);
  await js(`(() => {
    window.__rwHiddenMock = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__rwHiddenMock });
    document.dispatchEvent(new Event('visibilitychange'));
    return true;
  })()`);
  await sleep(300);
  const hiddenStart = await snap();
  await sleep(1600);
  const hiddenEnd = await snap();
  await js(`(() => {
    window.__rwHiddenMock = false;
    document.dispatchEvent(new Event('visibilitychange'));
    return true;
  })()`);
  const visibleAgain = await waitFor(`${rootSel}.__rainWindow.snapshot().listeningMs >= ${hiddenEnd.listeningMs + 700} && ${rootSel}.__rainWindow.snapshot().rafActive === true && ${rootSel}.__rainWindow.snapshot().audioState === 'running'`, 3500, 100).then(() => snap());
  const visibilityCleanup = await js(`(() => {
    delete document.hidden;
    delete window.__rwHiddenMock;
    return !Object.prototype.hasOwnProperty.call(document, 'hidden');
  })()`);
  const timerDeltaHidden = hiddenEnd.listeningMs - hiddenStart.listeningMs;
  check(
    '本次听雨计时：挂载后累加到 00:01 以上；切后台暂停计时 / rAF，音频 suspend；回前台继续计时、rAF 恢复、音频 running',
    timed.listeningMs >= 1200 && /^本次听雨 00:0[1-9]$/.test(clockDom)
      && runningAudio.audioCreated === true
      && hiddenStart.rafActive === false && hiddenStart.audioState === 'suspended'
      && timerDeltaHidden <= 400
      && visibleAgain.rafActive === true && visibleAgain.listeningMs >= hiddenEnd.listeningMs + 800
      && visibleAgain.audioState === 'running' && visibilityCleanup === true,
    JSON.stringify({ timed: { ms: timed.listeningMs, clock: clockDom }, runningAudio: { created: runningAudio.audioCreated, state: runningAudio.audioState }, hiddenStart: { raf: hiddenStart.rafActive, audio: hiddenStart.audioState, ms: hiddenStart.listeningMs }, hiddenEnd: { ms: hiddenEnd.listeningMs, delta: timerDeltaHidden }, visible: { raf: visibleAgain.rafActive, ms: visibleAgain.listeningMs, audio: visibleAgain.audioState }, visibilityCleanup })
  );

  /* ====================================================================
     8. 减弱动效
     ==================================================================== */
  await t.setReducedMotion(true);
  await sleep(120);
  await resetAndOpen();
  await scrollStageIntoView();
  rect = await canvasRect();
  const reduced0 = await snap();
  const reducedDom = await js(`(() => {
    const root = ${rootSel};
    return {
      indicatorDurations: [...root.querySelectorAll('.mod-rw-indicator')].map((el) => getComputedStyle(el).transitionDuration),
      hudDuration: getComputedStyle(root.querySelector('[data-rw-hud]')).transitionDuration,
      hintDuration: getComputedStyle(root.querySelector('[data-rw-hint]')).transitionDuration
    };
  })()`);
  await sleep(1100);
  const reducedIdle = await snap();
  // 减弱动效下擦雾、敲窗、长按仍可用且不启动常驻 rAF
  const reducedFogBefore = await fogAt(0.5, 0.62);
  await mouseDrag(pt(rect, 0.28, 0.62), pt(rect, 0.72, 0.62), 8, 15);
  await sleep(120);
  const reducedWiped = await snap();
  const reducedFogWiped = await fogAt(0.5, 0.62);
  await mouseTap(pt(rect, 0.5, 0.4), 65);
  const reducedKnock = await snap();
  await sleep(150);
  // 松手后雾气仍会通过低频按需重绘慢慢回凝（无常驻 rAF）
  await sleep(1300);
  const reducedRegenFog = await fogAt(0.5, 0.62);
  const reducedRegenSnap = await snap();
  // 呼吸测试
  const reducedBreathBefore = await fogAt(0.56, 0.36);
  await mouseDown(pt(rect, 0.56, 0.36).x, pt(rect, 0.56, 0.36).y);
  await sleep(660);
  const reducedBreathHold = await snap();
  const reducedBreathFog = await fogAt(0.56, 0.36);
  await mouseUp(pt(rect, 0.56, 0.36).x, pt(rect, 0.56, 0.36).y);
  await sleep(150);
  const reducedAfterBreath = await snap();
  check(
    '减弱动效：无 rAF、保留静态雨滴、关闭雨丝滚动 / 闪电 / 车灯扫光，CSS 过渡关闭，手动擦雾 / 敲窗 / 哈气与雾气慢回凝照常',
    reduced0.reduced === true && reduced0.rafActive === false
      && reduced0.dropCount === 0 && reduced0.staticDropCount >= 22
      && reduced0.lightningCount === 0 && reduced0.carSweepCount === 0
      && reducedIdle.rafActive === false && reducedIdle.lightningCount === 0 && reducedIdle.carSweepCount === 0
      && reducedDom.indicatorDurations.every((v) => v.split(',').every((x) => parseFloat(x) <= 0.0001))
      && reducedDom.hudDuration.split(',').every((x) => parseFloat(x) <= 0.0001)
      && reducedDom.hintDuration.split(',').every((x) => parseFloat(x) <= 0.0001)
      && reducedWiped.wipeCount === 1 && reducedWiped.rafActive === false
      && reducedFogWiped < reducedFogBefore - 0.35
      && reducedKnock.knockCount === 1 && reducedKnock.rafActive === false
      && reducedRegenSnap.rafActive === false && reducedRegenFog > reducedFogWiped + 0.02
      && reducedBreathHold.gestureMode === 'breath' && reducedBreathHold.breathCount === 1
      && reducedBreathFog > reducedBreathBefore + 0.12
      && reducedAfterBreath.gestureMode === 'idle' && reducedAfterBreath.knockCount === 1 && reducedAfterBreath.rafActive === false,
    JSON.stringify({ reduced0: { reduced: reduced0.reduced, raf: reduced0.rafActive, drops: reduced0.dropCount, static: reduced0.staticDropCount, lightning: reduced0.lightningCount, car: reduced0.carSweepCount }, reducedIdle: { raf: reducedIdle.rafActive, lightning: reducedIdle.lightningCount, car: reducedIdle.carSweepCount }, reducedDom, wipe: { count: reducedWiped.wipeCount, raf: reducedWiped.rafActive, before: reducedFogBefore, after: reducedFogWiped }, knock: { count: reducedKnock.knockCount, raf: reducedKnock.rafActive }, regen: { fog: reducedRegenFog, raf: reducedRegenSnap.rafActive }, breath: { mode: reducedBreathHold.gestureMode, count: reducedBreathHold.breathCount, before: reducedBreathBefore, fog: reducedBreathFog }, afterBreath: { mode: reducedAfterBreath.gestureMode, raf: reducedAfterBreath.rafActive } })
  );
  await shot('desktop-reduced.png');

  // 动态切换回普通模式：rAF 恢复、雨滴重新生成、指示器恢复 420ms
  await t.setReducedMotion(false);
  const motionRestored = await waitFor(`${rootSel}.__rainWindow.snapshot().reduced === false`, 2500, 80);
  await sleep(320);
  const normalAgain = await snap();
  const normalIndicatorDuration = await js(`getComputedStyle(${rootSel}.querySelector('[data-rw-scene-indicator]')).transitionDuration`);
  check(
    '运行时切换减弱动效：matchMedia 变化立即恢复 rAF 与动态雨滴，共享滑块过渡恢复 420ms',
    motionRestored && normalAgain.reduced === false && normalAgain.rafActive === true
      && normalAgain.dropCount > 0 && normalAgain.dropCount <= normalAgain.maxDrops
      && normalIndicatorDuration.split(',').some((v) => Math.abs(parseFloat(v) - 0.42) < 0.011),
    JSON.stringify({ motionRestored, normalAgain: { reduced: normalAgain.reduced, raf: normalAgain.rafActive, drops: normalAgain.dropCount, max: normalAgain.maxDrops }, normalIndicatorDuration })
  );

  /* ====================================================================
     9. 移动端布局与触控
     ==================================================================== */
  async function measureLayout() {
    return js(`(() => {
      const root = document.querySelector('.mod-rw-root');
      const stage = root.querySelector('.mod-rw-stage');
      const header = document.querySelector('.site-header');
      const hud = root.querySelector('[data-rw-hud]');
      const controls = [...root.querySelectorAll('.mod-rw-seg__btn, .mod-rw-action')];
      const assistantEls = [...document.querySelectorAll('.assistant-launcher, .assistant-edge, .assistant-panel')].filter((el) => {
        if (el.hidden) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const stageRect = stage.getBoundingClientRect();
      const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
      const assistantRects = assistantEls.map((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, selector: '.' + String(el.className || '').split(' ')[0] };
      });
      const intersectsAny = (rect) => assistantRects.some((a) => rect.left < a.right - 1 && rect.right > a.left + 1 && rect.top < a.bottom - 1 && rect.bottom > a.top + 1);
      const controlsEl = root.querySelector('[data-rw-controls]');
      const titleEl = root.querySelector('.mod-rw-title');
      const kickerEl = root.querySelector('.mod-rw-kicker');
      const hudCs = getComputedStyle(hud);
      return {
        innerW: window.innerWidth,
        innerH: window.innerHeight,
        scrollW: document.documentElement.scrollWidth,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        stage: { left: stageRect.left, right: stageRect.right, top: stageRect.top, bottom: stageRect.bottom, width: stageRect.width, height: stageRect.height },
        headerBottom,
        pageScrollH: document.documentElement.scrollHeight,
        hud: (() => { const r = hud.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, visible: getComputedStyle(hud).visibility !== 'hidden' }; })(),
        hudChrome: { borderTop: parseFloat(hudCs.borderTopWidth) || 0, boxShadow: hudCs.boxShadow },
        brand: root.querySelector('.mod-rw-brand')?.textContent.replace(/\s+/g, ' ').trim() || '',
        titleClipped: titleEl.scrollWidth > titleEl.clientWidth + 1,
        kickerClipped: kickerEl.scrollWidth > kickerEl.clientWidth + 1,
        fieldLabels: [...root.querySelectorAll('.mod-rw-field__label')].map((el) => el.textContent.trim()),
        controlsOverflow: controlsEl.scrollWidth - controlsEl.clientWidth,
        controlsOverflowX: getComputedStyle(controlsEl).overflowX,
        controls: controls.map((b) => { const r = b.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }; }),
        clock: (() => { const el = root.querySelector('[data-rw-clock]'); const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: el.textContent.trim() }; })(),
        hint: (() => { const el = root.querySelector('[data-rw-hint]'); const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, opacity: getComputedStyle(el).opacity }; })(),
        sideDisplay: getComputedStyle(root.querySelector('.mod-rw-side')).display,
        assistant: assistantRects,
        controlHitsAssistant: controls.map((b) => intersectsAny(b.getBoundingClientRect())),
        clockHitsAssistant: intersectsAny(root.querySelector('[data-rw-clock]').getBoundingClientRect()),
        hintHitsAssistant: intersectsAny(root.querySelector('[data-rw-hint]').getBoundingClientRect()),
        hudHitsAssistant: intersectsAny(hud.getBoundingClientRect())
      };
    })()`);
  }

  async function openMobile(width, height, { mobile = true, touch = true, dpr = 2, route = 'tool/rain-window', name = '' } = {}) {
    await t.setViewport(width, height, { mobile, touch, dpr });
    await t.goto('tools', 260);
    await js(`localStorage.removeItem('mod-rain-window-v1'); true`);
    await t.goto(route, 700);
    await waitRoot();
    await sleep(620);
  }

  // 390×844
  await openMobile(390, 844, { name: '390' });
  await sleep(400);
  const layout390 = await measureLayout();
  const hud390 = await js(`({
    rootTop: ${rootSel}.getBoundingClientRect().top,
    overflowHud: ${rootSel}.querySelector('[data-rw-hud]').scrollWidth - ${rootSel}.querySelector('[data-rw-hud]').clientWidth,
    overflowRoot: ${rootSel}.scrollWidth - ${rootSel}.clientWidth,
    focusLabel: ${rootSel}.querySelector('[data-rw-focus-label]').textContent.trim()
  })`);
  check(
    '390×844 竖屏：舞台与 HUD 收进一屏、无横向溢出、按钮均 ≥44px 且全部落在舞台 / 视口内，侧栏隐藏、助手不遮挡控制条',
    layout390.overflow <= 1 && layout390.hud.visible
      && layout390.stage.width <= 390 && layout390.stage.left >= -1 && layout390.stage.right <= 391
      && layout390.stage.bottom <= layout390.innerH + 1
      && layout390.stage.top >= layout390.headerBottom - 2
      && layout390.sideDisplay === 'none'
      && layout390.controls.every((b) => b.h >= 44 && b.w >= 44 && b.left >= -1 && b.right <= 391)
      && layout390.controls.every((b) => b.top >= layout390.hud.top - 1 && b.bottom <= layout390.hud.bottom + 1)
      && layout390.hud.left >= 0 && layout390.hud.right <= 390 && layout390.hud.bottom < layout390.stage.bottom
      && layout390.clock.bottom <= layout390.stage.bottom && layout390.clock.left >= layout390.stage.left
      && layout390.hint.bottom <= layout390.clock.top + 0.5 && layout390.hint.top >= layout390.hud.bottom - 1
      && layout390.hintHitsAssistant === false
      && layout390.clockHitsAssistant === false
      && layout390.controlHitsAssistant.every((hit) => hit === false)
      && layout390.controlsOverflow <= 1 && layout390.titleClipped === false && layout390.kickerClipped === false
      && JSON.stringify(layout390.fieldLabels) === JSON.stringify(['场景', '雨量'])
      && hud390.overflowHud <= 1 && hud390.overflowRoot <= 1,
    JSON.stringify({ layout390, hud390 })
  );
  await shot('mobile-390-neon.png');

  // 触控手势（390）：拖动擦雾不带动页面滚动；轻点敲窗；长按哈气
  await scrollStageIntoView();
  let mrect = await canvasRect();
  const scrollBeforeTouch = await js(`window.scrollY`);
  const touchFogBefore = await fogAt(0.5, 0.64);
  await t.touch('touchStart', [{ x: Math.round(mrect.x + mrect.w * 0.3), y: Math.round(mrect.y + mrect.h * 0.64), id: 1 }]);
  await sleep(25);
  for (let i = 1; i <= 10; i += 1) {
    await t.touch('touchMove', [{ x: Math.round(mrect.x + mrect.w * (0.3 + 0.4 * i / 10)), y: Math.round(mrect.y + mrect.h * 0.64), id: 1 }]);
    await sleep(15);
  }
  const scrollDuringTouch = await js(`window.scrollY`);
  await t.touch('touchEnd', []);
  await sleep(140);
  const scrollAfterTouch = await js(`window.scrollY`);
  const touchWipeSnap = await snap();
  const touchFogAfter = await fogAt(0.5, 0.64);
  check(
    '390 触控：手指拖动擦出清晰水痕且 touch-action none 不带动页面滚动（scrollY 不变）',
    touchWipeSnap.wipeCount === 1 && touchWipeSnap.knockCount === 0 && touchWipeSnap.breathCount === 0
      && touchFogAfter < touchFogBefore - 0.35
      && scrollDuringTouch === scrollBeforeTouch && scrollAfterTouch === scrollBeforeTouch,
    JSON.stringify({ wipe: touchWipeSnap.wipeCount, knock: touchWipeSnap.knockCount, breath: touchWipeSnap.breathCount, fogBefore: touchFogBefore, fogAfter: touchFogAfter, scroll: [scrollBeforeTouch, scrollDuringTouch, scrollAfterTouch] })
  );
  await shot('mobile-390-wiped.png');

  await touchTap(pt(mrect, 0.5, 0.42), 70);
  const touchTapSnap = await snap();
  check(
    '390 触控轻点：敲窗震雨并出现水波，不误触擦雾 / 长按',
    touchTapSnap.knockCount === 1 && touchTapSnap.wipeCount === 1 && touchTapSnap.breathCount === 0
      && touchTapSnap.rippleCount >= 1 && touchTapSnap.gestureMode === 'idle',
    JSON.stringify({ knock: touchTapSnap.knockCount, wipe: touchTapSnap.wipeCount, breath: touchTapSnap.breathCount, ripple: touchTapSnap.rippleCount })
  );

  const touchBreathBefore = await fogAt(0.56, 0.38);
  await t.touch('touchStart', [{ x: Math.round(mrect.x + mrect.w * 0.56), y: Math.round(mrect.y + mrect.h * 0.38), id: 1 }]);
  await sleep(650);
  const touchHoldSnap = await snap();
  const touchBreathFog = await fogAt(0.56, 0.38);
  await t.touch('touchEnd', []);
  await sleep(130);
  const touchAfterBreath = await snap();
  check(
    '390 触控长按：约 550ms 进入哈气、周围雾气变厚，不擦线、松手不补敲窗',
    touchHoldSnap.gestureMode === 'breath' && touchHoldSnap.breathCount === 1
      && touchHoldSnap.wipeCount === 1 && touchHoldSnap.knockCount === 1
      && touchBreathFog > touchBreathBefore + 0.12
      && touchAfterBreath.gestureMode === 'idle' && touchAfterBreath.knockCount === 1 && touchAfterBreath.breathCount === 1,
    JSON.stringify({ hold: { mode: touchHoldSnap.gestureMode, breath: touchHoldSnap.breathCount, wipe: touchHoldSnap.wipeCount, knock: touchHoldSnap.knockCount, fogBefore: touchBreathBefore, fogAfter: touchBreathFog }, after: { mode: touchAfterBreath.gestureMode, knock: touchAfterBreath.knockCount } })
  );

  // 手机专注模式截图
  await clickSel('[data-rw-focus]');
  await waitFor(`${rootSel}.__rainWindow.snapshot().controlsHidden === true`, 5200, 100);
  await sleep(320);
  await shot('mobile-390-focus.png');
  await js(`document.querySelectorAll('[data-rw-focus]')[0].click(); true`); // inert 时 DOM click 仍可退出，仅用于清理测试状态
  await sleep(120);

  // 375×667
  await openMobile(375, 667);
  await sleep(360);
  const layout375 = await measureLayout();
  check(
    '375×667 竖屏：舞台一屏收进、HUD 按钮 ≥44px 且不溢出、助手不遮挡控制条',
    layout375.overflow <= 1 && layout375.stage.bottom <= layout375.innerH + 1
      && layout375.stage.top >= layout375.headerBottom - 2
      && layout375.hud.visible && layout375.hud.right <= 375 && layout375.hud.left >= 0
      && layout375.controls.every((b) => b.h >= 44 && b.w >= 44 && b.left >= -1 && b.right <= 376)
      && layout375.controls.every((b) => b.top >= layout375.hud.top - 1 && b.bottom <= layout375.hud.bottom + 1)
      && layout375.controlHitsAssistant.every((hit) => hit === false) && layout375.clockHitsAssistant === false
      && layout375.hintHitsAssistant === false
      && layout375.hint.bottom <= layout375.clock.top + 0.5 && layout375.hint.top >= layout375.hud.bottom - 1
      && layout375.sideDisplay === 'none'
      && layout375.controlsOverflow <= 1 && layout375.titleClipped === false && layout375.kickerClipped === false,
    JSON.stringify(layout375)
  );
  await shot('mobile-375-neon.png');

  // 320×568 窄屏
  await openMobile(320, 568);
  await sleep(360);
  const layout320 = await measureLayout();
  const hud320 = await js(`({
    overflowHud: ${rootSel}.querySelector('[data-rw-hud]').scrollWidth - ${rootSel}.querySelector('[data-rw-hud]').clientWidth,
    overflowRoot: ${rootSel}.scrollWidth - ${rootSel}.clientWidth,
    sceneBtnWidths: [...${rootSel}.querySelectorAll('[data-rw-scene]')].map((b) => Math.round(b.getBoundingClientRect().width)),
    actionBtnWidths: [...${rootSel}.querySelectorAll('.mod-rw-action')].map((b) => Math.round(b.getBoundingClientRect().width)),
    clockText: ${rootSel}.querySelector('[data-rw-clock]').textContent.trim()
  })`);
  check(
    '320×568 窄屏：不横向溢出、HUD 控件不换出框且均 ≥44px，舞台一屏收进且助手不遮挡控制条',
    layout320.overflow <= 1 && hud320.overflowHud <= 1 && hud320.overflowRoot <= 1
      && layout320.stage.width <= 320 && layout320.stage.bottom <= layout320.innerH + 1
      && layout320.controls.every((b) => b.h >= 44 && b.w >= 44 && b.left >= -1 && b.right <= 321)
      && layout320.controls.every((b) => b.top >= layout320.hud.top - 1 && b.bottom <= layout320.hud.bottom + 1)
      && layout320.controlHitsAssistant.every((hit) => hit === false) && layout320.clockHitsAssistant === false
      && layout320.hintHitsAssistant === false
      && layout320.hint.bottom <= layout320.clock.top + 0.5 && layout320.hint.top >= layout320.hud.bottom - 1
      && layout320.hud.right <= 320 && layout320.hud.left >= 0
      && layout320.controlsOverflow > 0 && layout320.controlsOverflow <= 48
      && layout320.controlsOverflowX === 'auto'
      && layout320.titleClipped === false && layout320.kickerClipped === false,
    JSON.stringify({ layout320, hud320 })
  );
  await shot('mobile-320-neon.png');

  // 844×390 横屏
  await openMobile(844, 390, { mobile: true, touch: true, dpr: 2 });
  await sleep(360);
  const layoutLand = await measureLayout();
  const landInfo = await js(`({
    overflowHud: ${rootSel}.querySelector('[data-rw-hud]').scrollWidth - ${rootSel}.querySelector('[data-rw-hud]').clientWidth,
    actionLabels: [...${rootSel}.querySelectorAll('.mod-rw-action__label')].map((el) => getComputedStyle(el).display),
    hudHeight: Math.round(${rootSel}.querySelector('[data-rw-hud]').getBoundingClientRect().height),
    hintOpacity: getComputedStyle(${rootSel}.querySelector('[data-rw-hint]')).opacity,
    sideDisplay: getComputedStyle(${rootSel}.querySelector('.mod-rw-side')).display
  })`);
  check(
    '844×390 横屏：HUD 单行紧凑收纳（图标按钮 / 侧栏隐藏）、无横向溢出、舞台一屏可见、按钮 ≥44px 且助手不遮挡',
    layoutLand.overflow <= 1 && layoutLand.stage.bottom <= layoutLand.innerH + 1
      && layoutLand.stage.top >= -1 && layoutLand.stage.width <= 844
      && layoutLand.controls.every((b) => b.h >= 44 && b.w >= 44 && b.top >= -1 && b.bottom <= layoutLand.innerH + 1)
      && layoutLand.controls.every((b) => b.top >= layoutLand.hud.top - 1 && b.bottom <= layoutLand.hud.bottom + 1)
      && layoutLand.controlHitsAssistant.every((hit) => hit === false)
      && layoutLand.hintHitsAssistant === false && layoutLand.clockHitsAssistant === false
      && layoutLand.hint.bottom <= layoutLand.clock.top + 0.5 && layoutLand.hint.top >= layoutLand.hud.bottom - 1
      && layoutLand.sideDisplay === 'none' && landInfo.overflowHud <= 1 && landInfo.sideDisplay === 'none'
      && landInfo.actionLabels.every((v) => v === 'none')
      && landInfo.hudHeight <= 62 && layoutLand.hud.bottom < layoutLand.stage.bottom,
    JSON.stringify({ layoutLand, landInfo })
  );
  await shot('mobile-844-landscape.png');

  /* ====================================================================
     10. 路由清理（SPA 切换）
     ==================================================================== */
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await resetAndOpen();
  await scrollStageIntoView();
  rect = await canvasRect();
  await mouseTap(pt(rect, 0.5, 0.45), 65);
  await sleep(150);
  await mouseDrag(pt(rect, 0.3, 0.6), pt(rect, 0.7, 0.62), 8, 12);
  await clickSel('[data-rw-focus]');
  await sleep(200);
  const beforeLeave = await snap();
  await js(`window.__rwOldRoot = document.querySelector('.mod-rw-root'); location.hash = '#tools'; true`);
  const left = await waitFor(`!document.querySelector('.mod-rw-root')`, 5000, 80);
  await sleep(450);
  const cleanupState = await js(`(() => {
    const old = window.__rwOldRoot;
    const report = old?.__rwCleanupReport || null;
    return {
      rootGone: !document.querySelector('.mod-rw-root'),
      oldHook: old ? typeof old.__rainWindow : 'missing',
      report,
      liveCanvas: document.querySelectorAll('.mod-rw-canvas').length,
      bodyHasRoot: Boolean(document.querySelector('.mod-rw-root'))
    };
  })()`);
  check(
    '路由清理：SPA 离开后旧根 hook 删除、清理报告确认 rAF / 定时器 / 观察器 / 监听器全部释放、AudioContext close 并断开、无残留 DOM',
    left && beforeLeave.rafActive === true && beforeLeave.audioCreated === true
      && cleanupState.rootGone && cleanupState.oldHook === 'undefined'
      && cleanupState.liveCanvas === 0 && cleanupState.bodyHasRoot === false
      && cleanupState.report && cleanupState.report.aborted === true
      && cleanupState.report.rafActive === false && cleanupState.report.timersLeft === 0
      && cleanupState.report.audioCloseCalled === true && cleanupState.report.audioState === 'closed'
      && cleanupState.report.observersDisconnected === true && cleanupState.report.hookRemoved === true,
    JSON.stringify({ left, beforeLeave: { raf: beforeLeave.rafActive, audio: beforeLeave.audioState, ms: beforeLeave.listeningMs }, cleanupState })
  );
  await js(`delete window.__rwOldRoot; location.hash = '#tool/rain-window'; true`);
  const remounted = await waitFor(`Boolean(document.querySelector('.mod-rw-root')?.__rainWindow)`, 6000, 80);
  await sleep(420);
  const remountSnap = await snap();
  check(
    '重新进入雨窗解压：SPA 重新挂载成功，音频从关闭状态重新开始未自动创建，rAF 与计时正常',
    remounted && remountSnap.rafActive === true && remountSnap.audioCreated === false
      && remountSnap.listeningMs < 1200 && remountSnap.dropCount > 0
      && remountSnap.scene === beforeLeave.scene && remountSnap.rain === beforeLeave.rain && remountSnap.sound === beforeLeave.sound,
    JSON.stringify({ remounted, remountSnap: { raf: remountSnap.rafActive, audio: remountSnap.audioCreated, ms: remountSnap.listeningMs, drops: remountSnap.dropCount, scene: remountSnap.scene, rain: remountSnap.rain, sound: remountSnap.sound }, beforeLeave: { scene: beforeLeave.scene, rain: beforeLeave.rain, sound: beforeLeave.sound } })
  );

  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error('TEST ERROR', error);
  code = 1;
} finally {
  await t.close();
}
process.exit(code);
