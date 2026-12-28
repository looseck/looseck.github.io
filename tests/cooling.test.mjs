/**
 * 基地冷却核心交互回归：
 * 1. 路由挂载与共享天气缓存；
 * 2. 真实点击电源开机、状态与提示刷新；
 * 3. 模式 / 温度 / 风速 / 节能状态切换与本地持久化；
 * 4. 重载后读回设置；静态渐变背景不影响面板配色；
 * 5. 全程无控制台异常。
 * 运行：node tests/cooling.test.mjs --chrome <path>
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';

const t = await launchTestSite({ name: 'cooling' });
let code = 1;

try {
  const { js, sleep, waitFor, check } = t;
  await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 400);
  await waitFor(`!document.querySelector('.mod-cooling-root') && Boolean(document.querySelector('.site-root'))`, 8000);
  await sleep(120);
  await js(`localStorage.setItem('mod-cooling-state-v1', JSON.stringify({ temp: 26, mode: 'cool', fan: 2, swing: true, eco: false, sound: true })); true`);
  await t.goto('tool/cooling', 700);
  await waitFor(`Boolean(document.querySelector('.mod-cooling-root')) && document.querySelector('#mod-cooling-weather-temp')?.textContent !== '--'`, 8000);
  await sleep(260);

  const initial = await js(`(() => ({
    power: document.querySelector('.mod-cooling-root').dataset.power,
    mode: document.querySelector('.mod-cooling-root').dataset.mode,
    pill: document.querySelector('#mod-cooling-power-pill').textContent.trim(),
    unit: document.querySelector('#mod-cooling-unit-status').textContent.trim(),
    aria: document.querySelector('#mod-cooling-power').getAttribute('aria-pressed'),
    temp: document.querySelector('#mod-cooling-target-val').textContent.trim(),
    weather: document.querySelector('#mod-cooling-weather-temp').textContent.trim()
  }))()`);
  check('冷却核心可正常挂载并读取共享天气缓存',
    initial.power === 'off' && initial.mode === 'cool' && initial.pill === 'STANDBY' && initial.unit === 'OFFLINE'
    && initial.aria === 'false' && initial.temp === '26' && initial.weather === '13.4',
    JSON.stringify(initial));

  // 真实点击电源，验证此前 saveSettings 缺 writeJSON 导致的整机不可用问题已修复
  const rect = await js(`(() => {
    const r = document.querySelector('#mod-cooling-power').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x, y: rect.y });
  await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
  await sleep(650);
  const powered = await js(`(() => {
    const root = document.querySelector('.mod-cooling-root');
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('mod-cooling-state-v1') || 'null'); } catch (error) {}
    return {
      power: root.dataset.power,
      pill: document.querySelector('#mod-cooling-power-pill').textContent.trim(),
      unit: document.querySelector('#mod-cooling-unit-status').textContent.trim(),
      aria: document.querySelector('#mod-cooling-power').getAttribute('aria-pressed'),
      hint: document.querySelector('#mod-cooling-hint').textContent.trim(),
      saved
    };
  })()`);
  check('真实点击电源：设备开机且待机文案更新，设置成功写入本地存储',
    powered.power === 'on' && powered.pill === 'RUNNING' && powered.unit !== 'OFFLINE'
    && powered.aria === 'true' && !powered.hint.includes('待机中')
    && powered.saved && powered.saved.temp === 26 && powered.saved.mode === 'cool',
    JSON.stringify(powered));

  await js(`(() => {
    document.querySelector('.mod-cooling-mode-btn[data-mode="heat"]').click();
    document.querySelector('#mod-cooling-temp-down').click();
    document.querySelector('.mod-cooling-fan-btn[data-fan="4"]').click();
    document.querySelector('#mod-cooling-eco').click();
  })()`);
  await sleep(320);
  const adjusted = await js(`(() => {
    const root = document.querySelector('.mod-cooling-root');
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('mod-cooling-state-v1') || 'null'); } catch (error) {}
    return {
      mode: root.dataset.mode,
      temp: document.querySelector('#mod-cooling-target-val').textContent.trim(),
      modePressed: document.querySelector('.mod-cooling-mode-btn[data-mode="heat"]').getAttribute('aria-pressed'),
      fanPressed: document.querySelector('.mod-cooling-fan-btn[data-fan="4"]').getAttribute('aria-pressed'),
      fanLabel: document.querySelector('#mod-cooling-fan-label').textContent.trim(),
      ecoPressed: document.querySelector('#mod-cooling-eco').getAttribute('aria-pressed'),
      ecoState: document.querySelector('#mod-cooling-eco-state').textContent.trim(),
      saved
    };
  })()`);
  check('模式 / 温度 / 风速 / 节能控件均可用并同步保存',
    adjusted.mode === 'heat' && adjusted.temp === '25' && adjusted.modePressed === 'true'
    && adjusted.fanPressed === 'true' && adjusted.fanLabel === '高速'
    && adjusted.ecoPressed === 'true' && adjusted.ecoState === '开'
    && adjusted.saved && adjusted.saved.mode === 'heat' && adjusted.saved.temp === 25
    && adjusted.saved.fan === 4 && adjusted.saved.eco === true,
    JSON.stringify(adjusted));

  await js(`document.querySelector('.mod-cooling-mode-btn[data-mode="heat"]').click(); true`);
  await sleep(180);
  await t.goto('tool/cooling', 650);
  await waitFor(`Boolean(document.querySelector('.mod-cooling-root'))`, 8000);
  await sleep(300);
  const persisted = await js(`(() => ({
    temp: document.querySelector('#mod-cooling-target-val').textContent.trim(),
    mode: document.querySelector('.mod-cooling-root').dataset.mode,
    modePressed: document.querySelector('.mod-cooling-mode-btn[data-mode="heat"]').getAttribute('aria-pressed'),
    fanPressed: document.querySelector('.mod-cooling-fan-btn[data-fan="4"]').getAttribute('aria-pressed'),
    ecoPressed: document.querySelector('#mod-cooling-eco').getAttribute('aria-pressed')
  }))()`);
  check('重载冷却核心后读回已保存的温度 / 模式 / 风速 / 节能设置',
    persisted.temp === '25' && persisted.mode === 'heat' && persisted.modePressed === 'true'
    && persisted.fanPressed === 'true' && persisted.ecoPressed === 'true',
    JSON.stringify(persisted));

  const readCoolingLook = `(() => {
    const root = document.querySelector('.mod-cooling-root');
    const card = document.querySelector('.mod-cooling-card');
    const screen = document.querySelector('.mod-cooling-unit__screen');
    const mode = document.querySelector('.mod-cooling-mode-btn[data-mode="heat"]');
    const cs = getComputedStyle(card); const ss = getComputedStyle(screen); const ms = getComputedStyle(mode);
    return {
      cardBg: cs.backgroundColor,
      cardBorder: cs.borderTopColor,
      cardShadow: cs.boxShadow,
      screenBg: ss.backgroundColor,
      modeBg: ms.backgroundColor,
      modeColor: ms.color,
      hasRoot: Boolean(root)
    };
  })()`;
  await sleep(140);
  const normalLook = await js(readCoolingLook);
  await js(`document.documentElement.dataset.contrast = 'high'; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  await sleep(260);
  const staticLook = await js(readCoolingLook);
  await js(`delete document.documentElement.dataset.contrast; window.dispatchEvent(new CustomEvent('appearancechange')); true`);
  check('静态渐变背景下冷却核心面板配色保持普通模式原样',
    staticLook.hasRoot
    && JSON.stringify(staticLook) === JSON.stringify(normalLook),
    JSON.stringify({ normalLook, staticLook }));

  check('冷却核心全流程无控制台异常', t.runtimeErrors.length === 0, JSON.stringify(t.runtimeErrors));
  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error(error);
  t.check('测试流程完整执行', false, error?.stack || String(error));
  code = t.finish() ? 1 : 0;
} finally {
  await t.close();
}
process.exit(code);