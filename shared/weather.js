/* Shared weather data layer for the cooling core and mini-bay.
   Resolves the visitor's city from their network IP (two keyless sources,
   cached for 30 minutes), then fetches Open-Meteo weather for those coordinates.
   Weather is cached per location for 15 minutes and always resolves to
   normalized data: live, cached or deterministic fallback. */
import { readJSON, writeJSON } from './storage.js';

export const WEATHER_CACHE_KEY = 'mod-weather-hangzhou-v2';
export const WEATHER_LOCATION_CACHE_KEY = 'mod-weather-location-v1';
export const WEATHER_TTL_MS = 15 * 60 * 1000;
export const WEATHER_LOCATION_TTL_MS = 30 * 60 * 1000;
export const WEATHER_TIMEOUT_MS = 8000;
export const WEATHER_LOCATION_TIMEOUT_MS = 4500;

export const WEATHER_LOCATION = Object.freeze({
  id: 'hangzhou',
  city: '杭州',
  latin: 'HANGZHOU',
  lat: 30.2741,
  lon: 120.1551,
  timezone: 'Asia/Shanghai',
  source: 'default'
});

export const WEATHER_IP_ENDPOINTS = Object.freeze([
  'https://ipwho.is/?lang=zh-CN',
  'https://get.geojs.io/v1/ip/geo.json'
]);

const WEATHER_CURRENT = 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m';
const WEATHER_HOURLY = 'temperature_2m,weather_code,precipitation_probability,is_day';
const WEATHER_DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max';

const DIRS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

export function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function roundOne(value) {
  return Math.round(value * 10) / 10;
}

export function normalizeCode(code) {
  const value = Number(code);
  if (!Number.isFinite(value) || value < 0 || value > 99) return 2;
  return Math.round(value);
}

export function describeWeather(code, isDay = true) {
  const c = normalizeCode(code);
  if (c === 0) return { text: isDay ? '晴' : '晴夜', glyph: isDay ? '☀' : '☾', icon: isDay ? 'sun' : 'moon' };
  if (c === 1) return { text: '晴间多云', glyph: '☀', icon: 'partly' };
  if (c === 2) return { text: '多云', glyph: '☁', icon: 'partly' };
  if (c === 3) return { text: '阴', glyph: '☁', icon: 'cloudy' };
  if (c === 45 || c === 48) return { text: '雾', glyph: '≋', icon: 'fog' };
  if (c >= 51 && c <= 57) return { text: '毛毛雨', glyph: '☂', icon: 'drizzle' };
  if (c >= 61 && c <= 67) return { text: '雨', glyph: '☂', icon: 'rain' };
  if (c >= 71 && c <= 77) return { text: '雪', glyph: '❄', icon: 'snow' };
  if (c >= 80 && c <= 82) return { text: '阵雨', glyph: '☂', icon: 'rain' };
  if (c >= 85 && c <= 86) return { text: '阵雪', glyph: '❄', icon: 'snow' };
  if (c >= 95) return { text: '雷雨', glyph: '⚡', icon: 'thunder' };
  return { text: '多云', glyph: '☁', icon: 'partly' };
}

export function windDirectionText(degrees) {
  const deg = Number(degrees);
  if (!Number.isFinite(deg)) return '';
  const index = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return DIRS[index];
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function localDateTime(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function localDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function point(raw, key, fallback = 0) {
  const value = raw?.[key];
  if (Array.isArray(value)) return value;
  return fallback;
}

function numberAt(raw, key, index, fallback = 0) {
  const list = raw?.[key];
  const value = Number(Array.isArray(list) ? list[index] : NaN);
  return Number.isFinite(value) ? value : fallback;
}

/* ---------------- Location ---------------- */

export function isValidTimezone(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

function deviceTimezone() {
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isValidTimezone(timezone) ? timezone : '';
  } catch {
    return '';
  }
}

function locationIdFor(lat, lon) {
  return `${lat.toFixed(2)}-${lon.toFixed(2)}`;
}

export function normalizeWeatherLocation(raw, source = '') {
  if (!raw || typeof raw !== 'object') return null;
  const lat = Number(raw.lat ?? raw.latitude);
  const lon = Number(raw.lon ?? raw.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)
    || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const city = String(raw.city || raw.region || raw.country || '').trim().replace(/\s+/g, ' ').slice(0, 48);
  if (!city) return null;
  const src = source || raw.source || 'ip';
  const nearHangzhou = Math.abs(lat - WEATHER_LOCATION.lat) < 0.6
    && Math.abs(lon - WEATHER_LOCATION.lon) < 0.6
    && /杭州|hangzhou/i.test(city);
  if (nearHangzhou) {
    return { ...WEATHER_LOCATION, source: src === 'default' ? 'default' : src };
  }
  const rawTimezone = typeof raw.timezone === 'string' ? raw.timezone : raw.timezone?.id;
  const timezone = isValidTimezone(rawTimezone)
    ? rawTimezone
    : (deviceTimezone() || WEATHER_LOCATION.timezone);
  const latin = /^[\x20-\x7E]+$/.test(city) ? city.toUpperCase() : '';
  return {
    id: locationIdFor(lat, lon),
    city,
    latin,
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    timezone,
    source: src
  };
}

export function formatLocationLabel(location) {
  if (!location) return '';
  const city = String(location.city || '');
  const latin = String(location.latin || '');
  if (latin && latin.toUpperCase() !== city.toUpperCase()) return `${city} · ${latin}`;
  return city;
}

export function weatherCacheKey(location = WEATHER_LOCATION) {
  const loc = normalizeWeatherLocation(location, location?.source) || WEATHER_LOCATION;
  if (loc.id === 'hangzhou') return WEATHER_CACHE_KEY;
  const safeId = String(loc.id || locationIdFor(loc.lat, loc.lon)).replace(/[^a-zA-Z0-9._-]/g, '');
  return `mod-weather-${safeId}-v2`;
}

export function buildWeatherUrl(location = WEATHER_LOCATION) {
  const loc = normalizeWeatherLocation(location, location?.source) || WEATHER_LOCATION;
  const query = new URLSearchParams({
    latitude: String(loc.lat),
    longitude: String(loc.lon),
    current: WEATHER_CURRENT,
    hourly: WEATHER_HOURLY,
    daily: WEATHER_DAILY,
    timezone: loc.timezone,
    forecast_days: '7',
    wind_speed_unit: 'kmh'
  });
  return `https://api.open-meteo.com/v1/forecast?${query.toString()}`;
}

export const WEATHER_URL = buildWeatherUrl(WEATHER_LOCATION);

export function readWeatherLocation() {
  const cached = readJSON(WEATHER_LOCATION_CACHE_KEY, null);
  if (!cached || typeof cached !== 'object' || !cached.location) return null;
  const location = normalizeWeatherLocation(cached.location, 'ip');
  const fetchedAt = Number(cached.fetchedAt) || 0;
  if (!location || !fetchedAt) return null;
  return { location, fetchedAt, stale: Date.now() - fetchedAt >= WEATHER_LOCATION_TTL_MS };
}

export function writeWeatherLocation(location, fetchedAt = Date.now()) {
  const loc = normalizeWeatherLocation(location, 'ip');
  if (!loc) return false;
  return writeJSON(WEATHER_LOCATION_CACHE_KEY, { fetchedAt, location: loc });
}

function buildHourlyPoint(time, temp, code, precipProb, isDay) {
  const info = describeWeather(code, isDay);
  return {
    time: String(time || ''),
    label: String(time || '').slice(11, 16) || '--:--',
    temp: roundOne(temp),
    code: normalizeCode(code),
    desc: info.text,
    glyph: info.glyph,
    icon: info.icon,
    precipProb: Math.round(clampNumber(precipProb, 0, 100)),
    isDay: Boolean(isDay)
  };
}

export function buildSimulatedWeather(now = Date.now(), location = WEATHER_LOCATION) {
  const loc = normalizeWeatherLocation(location, location?.source) || { ...WEATHER_LOCATION };
  const date = new Date(now);
  const month = date.getMonth();
  const hour = date.getHours() + date.getMinutes() / 60;
  const seasonal = [4, 6, 11, 17, 22, 26, 30, 30, 26, 20, 13, 7][month];
  const diurnal = Math.sin(((hour - 8) / 24) * Math.PI * 2) * 3;
  const temp = roundOne(seasonal + diurnal + ((date.getDate() % 5) - 2) * 0.4);
  const humidity = clampNumber(Math.round(62 - (temp - 15) * 0.8), 35, 88);
  const wind = roundOne(8 + Math.sin(date.getDate()) * 3);
  const code = 2;
  const info = describeWeather(code, true);
  const daySeed = date.getDate();
  const current = {
    temp,
    feels: roundOne(temp - wind * 0.06),
    humidity,
    code,
    desc: info.text,
    glyph: info.glyph,
    icon: info.icon,
    isDay: true,
    cloud: 55,
    pressure: 1016,
    wind,
    windDir: 135,
    windDirText: windDirectionText(135),
    precipProb: 10,
    time: localDateTime(date),
    observedAt: null
  };

  const startHour = new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), 0, 0, 0);
  const hourly = [];
  for (let i = 0; i < 48; i += 1) {
    const pointDate = new Date(startHour.getTime() + i * 3600 * 1000);
    const h = pointDate.getHours();
    const wave = Math.sin(((h - 8) / 24) * Math.PI * 2) * 3;
    const hourTemp = roundOne(seasonal + wave + ((daySeed % 5) - 2) * 0.4);
    const day = h >= 6 && h <= 18;
    const hourCode = h >= 15 && h <= 17 ? 61 : 2;
    const precip = hourCode === 61 ? 55 : 10;
    hourly.push(buildHourlyPoint(localDateTime(pointDate), hourTemp, hourCode, precip, day));
  }

  const daily = [];
  for (let i = 0; i < 7; i += 1) {
    const dayDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() + i);
    const base = seasonal + ((i + daySeed) % 3 - 1) * 1.2;
    const max = roundOne(base + 3);
    const min = roundOne(base - 4);
    const dayCode = i === 1 ? 61 : i === 2 ? 3 : 2;
    const dayInfo = describeWeather(dayCode, true);
    const sunrise = `${localDate(dayDate)}T06:${52 + (i % 2)}`;
    const sunset = `${localDate(dayDate)}T17:${pad2(8 - i)}`;
    daily.push({
      date: localDate(dayDate),
      code: dayCode,
      desc: dayInfo.text,
      glyph: dayInfo.glyph,
      icon: dayInfo.icon,
      max,
      min,
      precipProb: dayCode === 61 ? 65 : 10 + (i % 3) * 5,
      sunrise,
      sunset,
      uvMax: roundOne(3.2 - (i % 3) * 0.4)
    });
  }

  return {
    location: { ...loc },
    current,
    hourly,
    daily,
    sunrise: daily[0].sunrise,
    sunset: daily[0].sunset,
    uvMax: daily[0].uvMax,
    simulated: true
  };
}

function validHourly(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    const temp = Number(item?.temp);
    if (!Number.isFinite(temp)) return null;
    const code = normalizeCode(item.code);
    const isDay = item.isDay !== false;
    const info = describeWeather(code, isDay);
    const time = String(item.time || '');
    const label = typeof item.label === 'string' && item.label
      ? item.label
      : time.slice(11, 16) || '--:--';
    return {
      time,
      label,
      temp: roundOne(temp),
      code,
      desc: info.text,
      glyph: info.glyph,
      icon: info.icon,
      precipProb: Math.round(clampNumber(Number(item.precipProb) || 0, 0, 100)),
      isDay
    };
  }).filter(Boolean);
}

function validDaily(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    const max = Number(item?.max);
    const min = Number(item?.min);
    if (!Number.isFinite(max) || !Number.isFinite(min)) return null;
    const code = normalizeCode(item.code);
    const info = describeWeather(code, true);
    return {
      date: String(item.date || ''),
      code,
      desc: info.text,
      glyph: info.glyph,
      icon: info.icon,
      max: roundOne(max),
      min: roundOne(min),
      precipProb: Math.round(clampNumber(Number(item.precipProb) || 0, 0, 100)),
      sunrise: typeof item.sunrise === 'string' ? item.sunrise : '',
      sunset: typeof item.sunset === 'string' ? item.sunset : '',
      uvMax: Number.isFinite(Number(item.uvMax)) ? roundOne(Number(item.uvMax)) : 0
    };
  }).filter(Boolean);
}

export function normalizeWeatherData(raw, location = null) {
  if (!raw || typeof raw !== 'object') return { data: null, error: 'missing' };
  const explicitLocation = normalizeWeatherLocation(location, location?.source);
  const rawLocation = normalizeWeatherLocation(raw.location, raw.location?.source);
  const loc = explicitLocation || rawLocation || { ...WEATHER_LOCATION };

  // Already-normalized cache shape.
  if (raw.current && typeof raw.current === 'object' && 'temp' in raw.current
    && Array.isArray(raw.hourly) && Array.isArray(raw.daily)) {
    const temp = Number(raw.current.temp);
    const humidity = Number(raw.current.humidity);
    const hourly = validHourly(raw.hourly);
    const daily = validDaily(raw.daily);
    if (!Number.isFinite(temp) || !Number.isFinite(humidity) || !hourly.length || !daily.length) {
      return { data: null, error: 'invalid' };
    }
    const code = normalizeCode(raw.current.code);
    const isDay = raw.current.isDay !== false;
    const info = describeWeather(code, isDay);
    const current = {
      temp: roundOne(temp),
      feels: Number.isFinite(Number(raw.current.feels)) ? roundOne(Number(raw.current.feels)) : roundOne(temp),
      humidity: Math.round(clampNumber(humidity, 0, 100)),
      code,
      desc: info.text,
      glyph: info.glyph,
      icon: info.icon,
      isDay,
      cloud: Math.round(clampNumber(Number(raw.current.cloud) || 0, 0, 100)),
      pressure: Number.isFinite(Number(raw.current.pressure)) ? Math.round(Number(raw.current.pressure)) : 1013,
      wind: Number.isFinite(Number(raw.current.wind)) ? roundOne(Number(raw.current.wind)) : 0,
      windDir: Number.isFinite(Number(raw.current.windDir)) ? Number(raw.current.windDir) : 0,
      windDirText: typeof raw.current.windDirText === 'string' && raw.current.windDirText
        ? raw.current.windDirText
        : windDirectionText(raw.current.windDir),
      precipProb: Math.round(clampNumber(Number(raw.current.precipProb) || 0, 0, 100)),
      time: typeof raw.current.time === 'string' ? raw.current.time : '',
      observedAt: typeof raw.current.observedAt === 'string' ? raw.current.observedAt : null
    };
    return {
      data: {
        location: { ...loc },
        current,
        hourly,
        daily,
        sunrise: daily[0].sunrise || '',
        sunset: daily[0].sunset || '',
        uvMax: daily[0].uvMax || 0,
        simulated: raw.simulated === true
      },
      error: null
    };
  }

  // Raw Open-Meteo response.
  const cur = raw.current;
  if (!cur || !Number.isFinite(Number(cur.temperature_2m))) {
    return { data: null, error: 'missing-current' };
  }
  const code = normalizeCode(cur.weather_code);
  const isDay = Number(cur.is_day) !== 0;
  const info = describeWeather(code, isDay);
  const hourlyTimes = point(raw.hourly, 'time', []);
  const hourlyTemps = point(raw.hourly, 'temperature_2m', []);
  const hourlyCodes = point(raw.hourly, 'weather_code', []);
  const hourlyPrecip = point(raw.hourly, 'precipitation_probability', []);
  const hourlyIsDay = point(raw.hourly, 'is_day', []);
  const hourly = [];
  for (let i = 0; i < hourlyTimes.length; i += 1) {
    const temp = Number(hourlyTemps[i]);
    if (!Number.isFinite(temp)) continue;
    hourly.push(buildHourlyPoint(
      hourlyTimes[i],
      temp,
      hourlyCodes[i],
      numberAt(raw.hourly, 'precipitation_probability', i, 0),
      hourlyIsDay.length ? Number(hourlyIsDay[i]) !== 0 : true
    ));
  }

  const dailyTimes = point(raw.daily, 'time', []);
  const dailyMax = point(raw.daily, 'temperature_2m_max', []);
  const dailyMin = point(raw.daily, 'temperature_2m_min', []);
  const dailyCodes = point(raw.daily, 'weather_code', []);
  const dailyPrecip = point(raw.daily, 'precipitation_probability_max', []);
  const dailySunrise = point(raw.daily, 'sunrise', []);
  const dailySunset = point(raw.daily, 'sunset', []);
  const dailyUv = point(raw.daily, 'uv_index_max', []);
  const daily = [];
  for (let i = 0; i < dailyTimes.length; i += 1) {
    const max = Number(dailyMax[i]);
    const min = Number(dailyMin[i]);
    if (!Number.isFinite(max) || !Number.isFinite(min)) continue;
    const dCode = normalizeCode(dailyCodes[i]);
    const dInfo = describeWeather(dCode, true);
    daily.push({
      date: String(dailyTimes[i] || ''),
      code: dCode,
      desc: dInfo.text,
      glyph: dInfo.glyph,
      icon: dInfo.icon,
      max: roundOne(max),
      min: roundOne(min),
      precipProb: Math.round(clampNumber(Number(dailyPrecip[i]) || 0, 0, 100)),
      sunrise: String(dailySunrise[i] || ''),
      sunset: String(dailySunset[i] || ''),
      uvMax: Number.isFinite(Number(dailyUv[i])) ? roundOne(Number(dailyUv[i])) : 0
    });
  }

  if (!hourly.length || !daily.length) return { data: null, error: 'missing-forecast' };

  const currentTime = typeof cur.time === 'string' ? cur.time : hourly[0].time;
  const currentHourKey = currentTime.slice(0, 13);
  const currentHour = hourly.find((item) => item.time.slice(0, 13) === currentHourKey);
  const windDir = Number(cur.wind_direction_10m);
  const current = {
    temp: roundOne(Number(cur.temperature_2m)),
    feels: Number.isFinite(Number(cur.apparent_temperature)) ? roundOne(Number(cur.apparent_temperature)) : roundOne(Number(cur.temperature_2m)),
    humidity: Math.round(clampNumber(Number(cur.relative_humidity_2m) || 0, 0, 100)),
    code,
    desc: info.text,
    glyph: info.glyph,
    icon: info.icon,
    isDay,
    cloud: Math.round(clampNumber(Number(cur.cloud_cover) || 0, 0, 100)),
    pressure: Number.isFinite(Number(cur.pressure_msl)) ? Math.round(Number(cur.pressure_msl)) : 1013,
    wind: Number.isFinite(Number(cur.wind_speed_10m)) ? roundOne(Number(cur.wind_speed_10m)) : 0,
    windDir: Number.isFinite(windDir) ? windDir : 0,
    windDirText: windDirectionText(windDir),
    precipProb: currentHour ? currentHour.precipProb : 0,
    time: currentTime,
    observedAt: typeof cur.time === 'string' ? cur.time : null
  };

  return {
    data: {
      location: { ...loc },
      current,
      hourly,
      daily,
      sunrise: daily[0].sunrise || '',
      sunset: daily[0].sunset || '',
      uvMax: daily[0].uvMax || 0,
      simulated: false
    },
    error: null
  };
}

export function readWeatherCache(location = null) {
  let loc = normalizeWeatherLocation(location, location?.source);
  if (!loc) {
    const cachedLocation = readWeatherLocation();
    loc = cachedLocation?.location || null;
  }
  if (!loc) return null;
  const cached = readJSON(weatherCacheKey(loc), null);
  if (!cached || typeof cached !== 'object' || !cached.data) return null;
  const { data } = normalizeWeatherData(cached.data, loc);
  if (!data) return null;
  const fetchedAt = Number(cached.fetchedAt) || 0;
  if (!fetchedAt) return null;
  return { data, fetchedAt, location: data.location };
}

export function writeWeatherCache(data, fetchedAt = Date.now(), location = null) {
  const loc = normalizeWeatherLocation(location || data?.location, location?.source || data?.location?.source || 'ip')
    || { ...WEATHER_LOCATION };
  const payload = data && typeof data === 'object' ? { ...data, location: { ...loc } } : data;
  return writeJSON(weatherCacheKey(loc), { fetchedAt, data: payload });
}

export function formatWeatherTime(timestamp, location = null) {
  if (!timestamp) return '';
  const loc = normalizeWeatherLocation(location, location?.source)
    || readWeatherLocation()?.location
    || WEATHER_LOCATION;
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: loc.timezone || WEATHER_LOCATION.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toTimeString().slice(0, 5);
  }
}

export function formatDayLabel(dateString, index) {
  if (index === 0) return '今天';
  if (index === 1) return '明天';
  try {
    return new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(
      new Date(`${dateString}T12:00:00+08:00`)
    ).replace('周', '周');
  } catch {
    return `第 ${index + 1} 天`;
  }
}

export function selectNextHours(data, count = 24) {
  const list = Array.isArray(data?.hourly) ? data.hourly : [];
  if (!list.length) return [];
  const key = String(data?.current?.time || '').slice(0, 13);
  let start = list.findIndex((item) => item.time.slice(0, 13) === key);
  if (start < 0) start = 0;
  return list.slice(start, start + count);
}

/* ---------------- Network ---------------- */

let inflight = null;
let inflightKey = '';
let inflightController = null;
let locationInflight = null;
let locationController = null;
let sessionLocation = null;
let lastLiveFetchedAt = 0;
let lastLiveCacheKey = '';

async function fetchJsonWithTimeout(url, { signal = null, timeout = 8000 } = {}) {
  const controller = new AbortController();
  const onAbort = () => {
    try { controller.abort(); } catch {}
  };
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = window.setTimeout(() => {
    try { controller.abort(); } catch {}
  }, timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    window.clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

async function resolveLocationFromIp() {
  const controller = new AbortController();
  locationController = controller;
  try {
    for (const url of WEATHER_IP_ENDPOINTS) {
      try {
        const data = await fetchJsonWithTimeout(url, {
          signal: controller.signal,
          timeout: WEATHER_LOCATION_TIMEOUT_MS
        });
        if (controller.signal.aborted) break;
        if (!data || data.success === false) continue;
        const location = normalizeWeatherLocation({
          city: data.city || data.region || data.country,
          lat: data.latitude,
          lon: data.longitude,
          timezone: typeof data.timezone === 'string' ? data.timezone : data.timezone?.id
        }, 'ip');
        if (location) {
          writeWeatherLocation(location);
          return location;
        }
      } catch {
        if (controller.signal.aborted) break;
      }
    }
    return null;
  } finally {
    if (locationController === controller) locationController = null;
  }
}

export function getWeatherLocation({ force = false } = {}) {
  const cached = readWeatherLocation();
  if (cached && !cached.stale && !force) return Promise.resolve(cached.location);
  if (sessionLocation && Date.now() - sessionLocation.fetchedAt < WEATHER_LOCATION_TTL_MS && !force) {
    return Promise.resolve(sessionLocation.location);
  }
  if (locationInflight && !force) return locationInflight;
  if (locationInflight && force && locationController) {
    try { locationController.abort(); } catch {}
  }
  const task = (async () => {
    const detected = await resolveLocationFromIp();
    if (detected) {
      sessionLocation = { location: detected, fetchedAt: Date.now() };
      return detected;
    }
    if (cached) {
      sessionLocation = { location: cached.location, fetchedAt: Date.now() };
      return cached.location;
    }
    const fallback = { ...WEATHER_LOCATION };
    sessionLocation = { location: fallback, fetchedAt: Date.now() };
    return fallback;
  })();
  locationInflight = task;
  task.finally(() => {
    if (locationInflight === task) locationInflight = null;
  });
  return task;
}

export function cancelWeatherFetch() {
  if (inflightController) {
    try { inflightController.abort(); } catch {}
  }
  if (locationController) {
    try { locationController.abort(); } catch {}
  }
  inflightController = null;
  inflight = null;
  inflightKey = '';
  locationController = null;
  locationInflight = null;
}

export async function fetchWeather({ force = false, location = null } = {}) {
  let loc = normalizeWeatherLocation(location, location?.source);
  if (!loc) loc = await getWeatherLocation();
  const cacheKey = weatherCacheKey(loc);
  const cached = readWeatherCache(loc);
  const now = Date.now();
  if (!force && cached && now - cached.fetchedAt < WEATHER_TTL_MS) {
    return {
      data: cached.data,
      source: cached.fetchedAt === lastLiveFetchedAt && cacheKey === lastLiveCacheKey ? 'live' : 'cache',
      fetchedAt: cached.fetchedAt,
      stale: false
    };
  }
  if (inflight && inflightKey === cacheKey && !force) return inflight;
  if (inflight) cancelWeatherFetch();

  const controller = new AbortController();
  inflightController = controller;
  let timedOut = false;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, WEATHER_TIMEOUT_MS);

  const task = (async () => {
    try {
      const response = await fetch(buildWeatherUrl(loc), {
        signal: controller.signal,
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = await response.json();
      const normalized = normalizeWeatherData(raw, loc);
      if (!normalized.data) throw new Error(normalized.error || '天气数据格式异常');
      const fetchedAt = Date.now();
      lastLiveFetchedAt = fetchedAt;
      lastLiveCacheKey = cacheKey;
      writeWeatherCache(normalized.data, fetchedAt, loc);
      return { data: normalized.data, source: 'live', fetchedAt, stale: false };
    } catch (error) {
      if (controller.signal.aborted && !timedOut) {
        return cached
          ? { data: cached.data, source: 'cache', fetchedAt: cached.fetchedAt, stale: true }
          : { data: buildSimulatedWeather(Date.now(), loc), source: 'fallback', fetchedAt: 0, stale: true };
      }
      return cached
        ? { data: cached.data, source: 'cache', fetchedAt: cached.fetchedAt, stale: true }
        : { data: buildSimulatedWeather(Date.now(), loc), source: 'fallback', fetchedAt: 0, stale: true };
    } finally {
      window.clearTimeout(timeout);
      if (inflightController === controller) inflightController = null;
    }
  })();

  inflight = task;
  inflightKey = cacheKey;
  task.finally(() => {
    if (inflight === task) {
      inflight = null;
      inflightKey = '';
    }
  });
  return task;
}