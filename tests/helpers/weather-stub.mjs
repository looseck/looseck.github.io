// 共享天气测试桩：拦截 Open-Meteo 请求，返回确定性的杭州天气响应。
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
  const payload = ${JSON.stringify(buildWeatherPayload())};
  const original = window.fetch;
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.includes('api.open-meteo.com')) {
      window.__weatherCalls += 1;
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return original(input, init);
  };
})();`;
