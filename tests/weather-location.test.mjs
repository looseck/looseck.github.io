/**
 * 天气按网络 IP 自动定位回归：
 * 1. 北京出口 IP：定位后请求 Open-Meteo 对应经纬度，摘要卡 / 天气窗 / 缓存 key 均为北京；
 * 2. 刷新只绕过天气缓存、复用 30 分钟定位缓存；重新进入页面直接复用定位与天气缓存；
 * 3. 定位过期后重新探测，主定位源失败自动切备用源（上海）；
 * 4. 基地冷却核心读取共享定位与对应城市天气缓存，城市名动态显示；
 * 5. 两个定位源都失败时回退杭州并标注「默认杭州（IP 定位不可用）」。
 * 运行：node tests/weather-location.test.mjs --chrome <path>
 */
import { launchTestSite } from './helpers/browser.mjs';
import { WEATHER_STUB } from './helpers/weather-stub.mjs';

const t = await launchTestSite({ name: 'weather-location' });
let code = 1;

await t.send('Page.addScriptToEvaluateOnNewDocument', { source: WEATHER_STUB });

try {
  const { js, sleep, waitFor, check } = t;
  await t.setViewport(1280, 900, { mobile: false, touch: false, dpr: 1 });
  await t.goto('portals', 400);
  await js(`localStorage.clear(); localStorage.setItem('__test_weather_ip', 'beijing'); true`);

  // ---------- 1. 北京 IP 首次定位与天气请求 ----------
  await t.goto('tool/mini-bay', 500);
  const beijingReady = await waitFor(
    `document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent.includes('北京 21°C')`,
    7000
  );
  await sleep(150);
  const beijingBoot = await js(`(() => {
    const loc = JSON.parse(localStorage.getItem('mod-weather-location-v1') || 'null');
    const cache = JSON.parse(localStorage.getItem('mod-weather-39.91-116.40-v2') || 'null');
    const urls = window.__weatherUrls.map((raw) => {
      const url = new URL(raw);
      return { lat: url.searchParams.get('latitude'), lon: url.searchParams.get('longitude'), tz: url.searchParams.get('timezone') };
    });
    return {
      summary: document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent || '',
      ipCalls: window.__weatherIpCalls,
      geoCalls: window.__weatherGeoIpCalls,
      urls,
      loc,
      cacheTemp: cache?.data?.current?.temp || null,
      cacheCity: cache?.data?.location?.city || '',
      hangzhouKey: localStorage.getItem('mod-weather-hangzhou-v2')
    };
  })()`);
  check('北京 IP：主定位源仅请求一次，按北京经纬度与 Asia/Shanghai 请求 Open-Meteo，不写杭州缓存',
    beijingReady
    && beijingBoot.ipCalls === 1 && beijingBoot.geoCalls === 0
    && beijingBoot.urls.length >= 1
    && beijingBoot.urls.every((item) => item.lat === '39.9075' && item.lon === '116.3972' && item.tz === 'Asia/Shanghai')
    && beijingBoot.cacheTemp === 21.4 && beijingBoot.cacheCity === '北京'
    && beijingBoot.hangzhouKey === null,
    JSON.stringify(beijingBoot));
  check('北京 IP：定位结果写入 30 分钟位置缓存并带 IP 来源，摘要卡显示北京 21°C',
    beijingBoot.loc?.location?.city === '北京' && beijingBoot.loc?.location?.source === 'ip'
    && /北京 21°C · 多云/.test(beijingBoot.summary)
    && Number.isFinite(beijingBoot.loc?.fetchedAt),
    JSON.stringify(beijingBoot));

  // ---------- 2. 天气窗动态城市与刷新 ----------
  await js(`document.querySelector('[data-mb-open="weather"]').click(); true`);
  const weatherReady = await waitFor(
    `Boolean(document.querySelector('.mod-mw-root'))
      && document.querySelector('[data-mw-badge]')?.textContent === 'LIVE'`,
    6000
  );
  await sleep(200);
  const beijingWindow = await js(`(() => {
    const root = document.querySelector('.mod-mw-root');
    return {
      place: root?.querySelector('[data-mw-place-text]')?.textContent || '',
      locationSource: root?.dataset.locationSource || '',
      temp: root?.querySelector('[data-mw-temp]')?.textContent || '',
      foot: root?.querySelector('[data-mw-foot]')?.textContent || ''
    };
  })()`);
  check('天气窗：城市标题改为北京、来源标记 ip，页脚注明按网络 IP 定位且不再写死杭州',
    weatherReady
    && beijingWindow.place === '北京'
    && beijingWindow.locationSource === 'ip'
    && beijingWindow.temp === '21'
    && beijingWindow.foot.includes('按网络 IP 定位')
    && !beijingWindow.foot.includes('固定杭州'),
    JSON.stringify(beijingWindow));

  const beforeRefresh = await js(`({ weather: window.__weatherCalls, ip: window.__weatherIpCalls })`);
  await js(`document.querySelector('[data-mw-refresh]').click(); true`);
  const refreshed = await waitFor(
    `window.__weatherCalls > ${beforeRefresh.weather}
      && !document.querySelector('[data-mw-refresh]').classList.contains('is-spinning')`,
    3000
  );
  const afterRefresh = await js(`({ weather: window.__weatherCalls, ip: window.__weatherIpCalls })`);
  check('手动刷新只重新请求天气，不重复消耗 IP 定位请求',
    refreshed && afterRefresh.weather > beforeRefresh.weather && afterRefresh.ip === beforeRefresh.ip,
    JSON.stringify({ beforeRefresh, afterRefresh }));

  // ---------- 3. 重新进入页面复用定位与天气缓存 ----------
  await t.goto('tool/mini-bay', 500);
  const reuseReady = await waitFor(
    `document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent.includes('北京 21°C')`,
    6000
  );
  await sleep(120);
  const reuse = await js(`({
    ip: window.__weatherIpCalls,
    weather: window.__weatherCalls,
    summary: document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent || '',
    locCity: JSON.parse(localStorage.getItem('mod-weather-location-v1') || 'null')?.location?.city || ''
  })`);
  check('重新进入：30 分钟定位缓存与 15 分钟天气缓存都命中，零网络请求且摘要仍为北京',
    reuseReady && reuse.ip === 0 && reuse.weather === 0
    && reuse.locCity === '北京' && /北京 21°C · 多云/.test(reuse.summary),
    JSON.stringify(reuse));

  // ---------- 4. 定位过期 + 主源失败时切换备用源（上海） ----------
  await js(`(() => {
    const key = 'mod-weather-location-v1';
    const cached = JSON.parse(localStorage.getItem(key));
    cached.fetchedAt = Date.now() - 31 * 60 * 1000;
    localStorage.setItem(key, JSON.stringify(cached));
    localStorage.setItem('__test_weather_ip', 'primary-fail');
    return true;
  })()`);
  await t.goto('tool/mini-bay', 500);
  const shanghaiReady = await waitFor(
    `document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent.includes('Shanghai 16°C')`,
    7000
  );
  await sleep(150);
  const shanghaiBoot = await js(`(() => {
    const urls = window.__weatherUrls.map((raw) => {
      const url = new URL(raw);
      return { lat: url.searchParams.get('latitude'), lon: url.searchParams.get('longitude') };
    });
    const cache = JSON.parse(localStorage.getItem('mod-weather-31.23-121.47-v2') || 'null');
    const loc = JSON.parse(localStorage.getItem('mod-weather-location-v1') || 'null');
    return {
      ipCalls: window.__weatherIpCalls,
      geoCalls: window.__weatherGeoIpCalls,
      urls,
      cacheTemp: cache?.data?.current?.temp || null,
      locCity: loc?.location?.city || '',
      locSource: loc?.location?.source || '',
      beijingStillCached: Boolean(localStorage.getItem('mod-weather-39.91-116.40-v2')),
      summary: document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent || ''
    };
  })()`);
  check('定位过期：主源失败后自动切换备用 IP 源，写入上海位置缓存并按上海坐标请求天气，旧北京缓存保留',
    shanghaiReady
    && shanghaiBoot.ipCalls === 1 && shanghaiBoot.geoCalls === 1
    && shanghaiBoot.urls.length >= 1
    && shanghaiBoot.urls.every((item) => item.lat === '31.2304' && item.lon === '121.4737')
    && shanghaiBoot.cacheTemp === 16.4
    && shanghaiBoot.locCity === 'Shanghai' && shanghaiBoot.locSource === 'ip'
    && shanghaiBoot.beijingStillCached
    && /Shanghai 16°C/.test(shanghaiBoot.summary),
    JSON.stringify(shanghaiBoot));

  // ---------- 5. 冷却核心共用定位与对应城市缓存 ----------
  await t.goto('tool/cooling', 600);
  const coolingReady = await waitFor(
    `document.querySelector('#mod-cooling-weather-city')?.textContent === 'Shanghai'
      && document.querySelector('#mod-cooling-weather-temp')?.textContent === '16.4'`,
    6000
  );
  const cooling = await js(`(() => {
    const w = document.querySelector('.mod-cooling-weather');
    return {
      city: w?.querySelector('#mod-cooling-weather-city')?.textContent || '',
      temp: w?.querySelector('#mod-cooling-weather-temp')?.textContent || '',
      badge: w?.querySelector('#mod-cooling-weather-badge')?.textContent || '',
      desc: w?.querySelector('#mod-cooling-weather-desc')?.textContent || '',
      ip: window.__weatherIpCalls,
      weather: window.__weatherCalls
    };
  })()`);
  check('基地冷却核心读取共享定位与上海天气缓存，天气卡城市动态显示 Shanghai',
    coolingReady && cooling.city === 'Shanghai' && cooling.temp === '16.4'
    && cooling.badge === 'CACHE' && cooling.desc.includes('多云')
    && cooling.ip === 0 && cooling.weather === 0,
    JSON.stringify(cooling));

  // ---------- 6. 双定位源失败回退杭州 ----------
  await js(`(() => {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith('mod-weather')) localStorage.removeItem(key);
    });
    localStorage.setItem('__test_weather_ip', 'all-fail');
    return true;
  })()`);
  await t.goto('tool/mini-bay', 500);
  const fallbackReady = await waitFor(
    `document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent.includes('杭州 13°C')`,
    8000
  );
  await js(`document.querySelector('[data-mb-open="weather"]').click(); true`);
  await waitFor(`Boolean(document.querySelector('.mod-mw-root'))`, 6000);
  await waitFor(
    `document.querySelector('[data-mw-badge]')?.textContent === 'LIVE'
      || document.querySelector('[data-mw-badge]')?.textContent === 'CACHE'`,
    6000
  );
  await sleep(200);
  const fallback = await js(`(() => {
    const root = document.querySelector('.mod-mw-root');
    return {
      place: root?.querySelector('[data-mw-place-text]')?.textContent || '',
      locationSource: root?.dataset.locationSource || '',
      foot: root?.querySelector('[data-mw-foot]')?.textContent || '',
      temp: root?.querySelector('[data-mw-temp]')?.textContent || '',
      ipCalls: window.__weatherIpCalls,
      geoCalls: window.__weatherGeoIpCalls,
      locationCache: localStorage.getItem('mod-weather-location-v1'),
      hangzhouCache: Boolean(localStorage.getItem('mod-weather-hangzhou-v2')),
      summary: document.querySelector('[data-mb-open="weather"] .mod-mb-card__summary')?.textContent || ''
    };
  })()`);
  check('双定位源都失败：回退默认杭州并标注 IP 定位不可用，不把回退结果写入定位缓存，天气缓存继续可用',
    fallbackReady
    && fallback.ipCalls === 1 && fallback.geoCalls === 1
    && fallback.place === '杭州 · HANGZHOU'
    && fallback.locationSource === 'default'
    && fallback.foot.includes('默认杭州（IP 定位不可用）')
    && fallback.temp === '13'
    && fallback.locationCache === null
    && fallback.hangzhouCache
    && /杭州 13°C/.test(fallback.summary),
    JSON.stringify(fallback));

  code = t.finish() ? 1 : 0;
} catch (error) {
  console.error('ERROR', error);
  code = 1;
} finally {
  await t.close();
}
process.exit(code);