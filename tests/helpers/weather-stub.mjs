// 共享天气测试桩：拦截 IP 定位与 Open-Meteo 请求。
// 默认返回确定性的杭州定位与杭州天气；可通过 localStorage['__test_weather_ip']
// 切换 beijing / primary-fail / all-fail 以测试按 IP 定位、备用源与回退。
export function pad2(value) { return String(value).padStart(2, '0'); }
export function dateStr(date) { return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`; }
export function buildWeatherPayload() {
  const now = new Date();
  const hourlyTimes = [];
  for (let i = 0; i < 48; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), 0, 0, 0);
    d.setHours(d.getHours() + i);
    hourlyTimes.push(`${dateStr(d)}T${pad2(d.getHours())}:00`);
  }
  const dailyTimes = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    dailyTimes.push(dateStr(d));
  }
  return {
    current: {
      time: `${dateStr(now)}T${pad2(now.getHours())}:15`,
      temperature_2m: 13.4, relative_humidity_2m: 64, apparent_temperature: 11.8,
      is_day: 1, weather_code: 2, cloud_cover: 48, pressure_msl: 1018,
      wind_speed_10m: 9.6, wind_direction_10m: 135
    },
    hourly: {
      time: hourlyTimes,
      temperature_2m: hourlyTimes.map((_, i) => Math.round((11 + Math.sin(i / 3) * 4 + (i > 6 && i < 16 ? 3 : 0)) * 10) / 10),
      weather_code: hourlyTimes.map((_, i) => (i % 7 === 3 ? 61 : i % 5 === 1 ? 1 : 2)),
      precipitation_probability: hourlyTimes.map((_, i) => (i % 7 === 3 ? 62 : i % 4 === 0 ? 15 : 5)),
      is_day: hourlyTimes.map((item) => { const h = Number(item.slice(11, 13)); return h >= 6 && h <= 18 ? 1 : 0; })
    },
    daily: {
      time: dailyTimes,
      weather_code: [2, 61, 3, 1, 0, 80, 2],
      temperature_2m_max: [15, 12, 13, 16, 18, 14, 15],
      temperature_2m_min: [7, 8, 6, 5, 6, 9, 8],
      precipitation_probability_max: [15, 70, 30, 5, 0, 55, 20],
      sunrise: dailyTimes.map((d) => `${d}T06:52`),
      sunset: dailyTimes.map((d) => `${d}T17:05`),
      uv_index_max: [4.1, 2.0, 3.2, 5.0, 4.6, 2.4, 3.8]
    }
  };
}

export const WEATHER_STUB = `(() => {
  window.__weatherCalls = 0;
  window.__weatherIpCalls = 0;
  window.__weatherGeoIpCalls = 0;
  window.__weatherUrls = [];
  window.__weatherIpUrls = [];
  const basePayload = ${JSON.stringify(buildWeatherPayload())};
  const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
  const mode = () => {
    try { return localStorage.getItem('__test_weather_ip') || 'hangzhou'; } catch { return 'hangzhou'; }
  };
  const original = window.fetch;
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    const currentMode = mode();
    if (url.includes('ipwho.is')) {
      window.__weatherIpCalls += 1;
      window.__weatherIpUrls.push(url);
      if (currentMode === 'all-fail' || currentMode === 'primary-fail') return json({ success: false }, 500);
      if (currentMode === 'beijing') {
        return json({ success: true, city: '北京', region: '北京市', country: '中国', latitude: 39.9075, longitude: 116.3972, timezone: { id: 'Asia/Shanghai' } });
      }
      return json({ success: true, city: '杭州', region: '浙江省', country: '中国', latitude: 30.2741, longitude: 120.1551, timezone: { id: 'Asia/Shanghai' } });
    }
    if (url.includes('get.geojs.io')) {
      window.__weatherGeoIpCalls += 1;
      window.__weatherIpUrls.push(url);
      if (currentMode === 'all-fail') return json({}, 500);
      if (currentMode === 'primary-fail') {
        return json({ city: 'Shanghai', country: 'China', latitude: '31.2304', longitude: '121.4737', timezone: 'Asia/Shanghai' });
      }
      if (currentMode === 'beijing') {
        return json({ city: 'Beijing', country: 'China', latitude: '39.9075', longitude: '116.3972', timezone: 'Asia/Shanghai' });
      }
      return json({ city: 'Hangzhou', country: 'China', latitude: '30.2741', longitude: '120.1551', timezone: 'Asia/Shanghai' });
    }
    if (url.includes('api.open-meteo.com')) {
      window.__weatherCalls += 1;
      window.__weatherUrls.push(url);
      const parsed = new URL(url);
      const latitude = parsed.searchParams.get('latitude') || '';
      const payload = JSON.parse(JSON.stringify(basePayload));
      if (latitude.startsWith('39.9')) payload.current.temperature_2m = 21.4;
      else if (latitude.startsWith('31.2')) payload.current.temperature_2m = 16.4;
      const shifted = (() => {
        try { return localStorage.getItem('__test_weather_shift') === '1'; } catch { return false; }
      })();
      if (shifted) {
        payload.current.temperature_2m = 18.6;
        payload.current.apparent_temperature = 16.1;
        payload.current.relative_humidity_2m = 72;
        payload.current.pressure_msl = 1004;
        payload.current.wind_speed_10m = 14.2;
        payload.current.weather_code = 1;
        payload.daily.temperature_2m_max = [22, 20, 19, 23, 25, 21, 20];
        payload.daily.temperature_2m_min = [12, 11, 10, 9, 11, 13, 12];
        payload.daily.precipitation_probability_max = [5, 20, 10, 0, 0, 15, 5];
        payload.daily.weather_code = [1, 2, 0, 0, 1, 80, 2];
        payload.daily.uv_index_max = [5.2, 3.1, 4.2, 6.0, 5.5, 3.3, 4.7];
      }
      return json(payload);
    }
    return original(input, init);
  };
})();`;