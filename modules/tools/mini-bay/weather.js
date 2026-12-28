import {
  WEATHER_LOCATION,
  formatLocationLabel,
  fetchWeather,
  formatDayLabel,
  formatWeatherTime,
  readWeatherCache,
  selectNextHours,
  cancelWeatherFetch,
} from '../../../shared/weather.js';
import { MOTION } from '../../../shared/motion.js';
import { prefersReducedMotion } from '../../../shared/dom.js';

export const id = 'weather';

const ICONS = {
  sun: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.6v2.1M12 19.3v2.1M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M2.6 12h2.1M19.3 12h2.1M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.4 14.2A7.8 7.8 0 0 1 9.8 4.6a7.9 7.9 0 1 0 9.6 9.6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M17.5 4.2v2.2M16.4 5.3h2.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  partly: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8.4 5.2a4 4 0 0 1 4.9 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M7.4 2.6v1.7M3.9 4.5l1.2 1.2M2.6 8.8h1.7M11 4.5 9.8 5.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M7.3 19.5h9.4a3.4 3.4 0 0 0 .4-6.8 5 5 0 0 0-9.5-1.1A4 4 0 0 0 7.3 19.5z" fill="rgba(5,12,22,0.5)" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  cloudy: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.2 19h9.6a3.5 3.5 0 0 0 .4-7 5.1 5.1 0 0 0-9.8-1.1A4.1 4.1 0 0 0 7.2 19z" fill="rgba(5,12,22,0.5)" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  fog: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.2 14.5h9.6a3.3 3.3 0 0 0 .4-6.6 4.9 4.9 0 0 0-9.4-1A3.9 3.9 0 0 0 7.2 14.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.5 17.6h15M6.8 20.3h10.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  drizzle: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.2 14.6h9.6a3.3 3.3 0 0 0 .4-6.6 4.9 4.9 0 0 0-9.4-1A3.9 3.9 0 0 0 7.2 14.6z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 17.8v1.2M12 17.8v1.8M15.5 17.8v1.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  rain: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.2 14h9.6a3.3 3.3 0 0 0 .4-6.6 4.9 4.9 0 0 0-9.4-1A3.9 3.9 0 0 0 7.2 14z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m8.2 16.7-1 3M12.3 16.7l-1 3M16.4 16.7l-1 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  snow: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.2 14h9.6a3.3 3.3 0 0 0 .4-6.6 4.9 4.9 0 0 0-9.4-1A3.9 3.9 0 0 0 7.2 14z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.6 17.2v2.2M7.5 18.3h2.2M15.4 17.2v2.2M14.3 18.3h2.2M12 18.8v.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>',
  thunder: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.2 13.8h9.6a3.3 3.3 0 0 0 .4-6.6 4.9 4.9 0 0 0-9.4-1A3.9 3.9 0 0 0 7.2 13.8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m12.4 15.2-2.2 3.4h2.8l-1 3.1 3.2-4.2h-2.7l1-2.3z" fill="currentColor" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>'
};

const TEMPLATE = `
  <div class="mod-mw-root" data-source="loading" aria-label="天气观测站">
    <section class="mod-mw-hero" aria-label="当前天气">
      <div class="mod-mw-hero__top">
        <div class="mod-mw-place">
          <span class="mod-mw-place__dot" aria-hidden="true"></span>
          <span data-mw-place-text>定位中…</span>
        </div>
        <button class="mod-mw-refresh" type="button" data-mw-refresh aria-label="刷新天气" title="刷新天气">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4.5V10h-5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span data-mw-refresh-label>刷新</span>
        </button>
      </div>
      <div class="mod-mw-now">
        <div class="mod-mw-now__main">
          <span class="mod-mw-now__icon" data-mw-icon aria-hidden="true">${ICONS.partly}</span>
          <div class="mod-mw-now__read">
            <div class="mod-mw-temp"><span data-mw-temp>--</span><small>°C</small></div>
            <p class="mod-mw-desc" data-mw-desc>正在同步天气…</p>
          </div>
        </div>
        <div class="mod-mw-now__side">
          <span class="mod-mw-badge" data-mw-badge data-source="loading">SYNC</span>
          <span class="mod-mw-range" data-mw-range>今日 -- / --</span>
        </div>
      </div>
      <div class="mod-mw-sunline">
        <span>日出 <b data-mw-sunrise>--</b></span>
        <span>日落 <b data-mw-sunset>--</b></span>
        <span class="mod-mw-updated" data-mw-updated>等待同步</span>
      </div>
    </section>

    <div class="mod-mw-sync" data-mw-sync role="status">正在定位所在城市并连接 Open-Meteo…</div>

    <section class="mod-mw-section" aria-label="当前指标">
      <h3 class="mod-mw-section__title">当前指标 <span>OBSERVED</span></h3>
      <div class="mod-mw-metrics" data-mw-metrics></div>
    </section>

    <section class="mod-mw-section" aria-label="未来 24 小时">
      <h3 class="mod-mw-section__title">未来 24 小时 <span>HOURLY</span></h3>
      <div class="mod-mw-hourly" data-mw-hourly role="list"></div>
    </section>

    <section class="mod-mw-section" aria-label="未来 7 天">
      <h3 class="mod-mw-section__title">未来 7 天 <span>DAILY</span></h3>
      <div class="mod-mw-daily" data-mw-daily></div>
    </section>

    <p class="mod-mw-foot" data-mw-foot>Open-Meteo · 按网络 IP 定位 · 15 分钟缓存 · 仅定位与天气会联网</p>
  </div>
`;

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatTemp(value) {
  return Number.isFinite(Number(value)) ? String(Math.round(Number(value))) : '--';
}

function formatSunTime(value) {
  const time = String(value || '').slice(11, 16);
  return time || '--:--';
}

function sourceText(source) {
  if (source === 'live') return 'LIVE';
  if (source === 'cache') return 'CACHE';
  return 'SIM';
}

export function mount(container, ctx = {}) {
  container.innerHTML = TEMPLATE;
  const root = container.querySelector('.mod-mw-root');
  const refs = {
    place: container.querySelector('[data-mw-place-text]'),
    refresh: container.querySelector('[data-mw-refresh]'),
    refreshLabel: container.querySelector('[data-mw-refresh-label]'),
    icon: container.querySelector('[data-mw-icon]'),
    temp: container.querySelector('[data-mw-temp]'),
    desc: container.querySelector('[data-mw-desc]'),
    badge: container.querySelector('[data-mw-badge]'),
    range: container.querySelector('[data-mw-range]'),
    sunrise: container.querySelector('[data-mw-sunrise]'),
    sunset: container.querySelector('[data-mw-sunset]'),
    updated: container.querySelector('[data-mw-updated]'),
    sync: container.querySelector('[data-mw-sync]'),
    metrics: container.querySelector('[data-mw-metrics]'),
    hourly: container.querySelector('[data-mw-hourly]'),
    daily: container.querySelector('[data-mw-daily]'),
    foot: container.querySelector('[data-mw-foot]')
  };

  let disposed = false;
  let loading = false;
  let requestId = 0;
  let tempFrame = 0;
  let displayedTemp = null;
  let previousMetrics = new Map();
  let previousDaily = new Map();
  let hasRendered = false;

  function setLoading(next) {
    loading = next;
    root.dataset.source = next ? 'loading' : root.dataset.source;
    if (next && refs.badge.dataset.source !== 'loading') {
      refs.badge.textContent = 'SYNC';
      refs.badge.dataset.source = 'loading';
      pulseBadge();
    }
    refs.refresh.classList.toggle('is-spinning', next);
    refs.refresh.setAttribute('aria-busy', String(next));
    refs.refreshLabel.textContent = next ? '同步中' : '刷新';
    refs.sync.hidden = !next;
  }

  function pulseBadge() {
    if (prefersReducedMotion()) return;
    refs.badge.getAnimations().forEach((anim) => { try { anim.cancel(); } catch {} });
    refs.badge.animate([
      { transform: 'scale(0.9)', opacity: 0.55 },
      { transform: 'scale(1.04)', opacity: 1, offset: 0.65 },
      { transform: 'scale(1)', opacity: 1 }
    ], {
      duration: MOTION.fast,
      easing: MOTION.easeFast
    });
  }

  function setTempValue(nextTemp) {
    const value = Number(nextTemp);
    const text = formatTemp(value);
    if (tempFrame) {
      cancelAnimationFrame(tempFrame);
      tempFrame = 0;
    }
    const previous = displayedTemp;
    displayedTemp = value;
    if (previous === null || !Number.isFinite(previous) || !Number.isFinite(value)
      || prefersReducedMotion() || formatTemp(previous) === text) {
      refs.temp.textContent = text;
      return;
    }
    const duration = MOTION.indicator;
    const start = performance.now();
    const tick = (now) => {
      if (disposed) {
        tempFrame = 0;
        return;
      }
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      refs.temp.textContent = formatTemp(previous + (value - previous) * eased);
      if (progress < 1) {
        tempFrame = requestAnimationFrame(tick);
      } else {
        tempFrame = 0;
        refs.temp.textContent = text;
      }
    };
    tempFrame = requestAnimationFrame(tick);
  }

  function renderMetrics(data) {
    const c = data.current;
    const items = [
      ['体感', `${Number(c.feels).toFixed(1)}°`],
      ['湿度', `${c.humidity}%`],
      ['降水概率', `${c.precipProb}%`],
      ['风', `${c.windDirText || '--'} ${Number(c.wind).toFixed(1)} km/h`],
      ['气压', `${c.pressure} hPa`],
      ['紫外线', `UV ${Number(data.uvMax || 0).toFixed(1)}`]
    ];
    const nextMetrics = new Map();
    refs.metrics.replaceChildren();
    items.forEach(([label, value], index) => {
      const cell = makeEl('div', 'mod-mw-metric');
      if (index === 3) cell.classList.add('mod-mw-metric--wide');
      const valueNode = makeEl('strong', 'mod-mw-metric__value', value);
      const previous = previousMetrics.get(label);
      if (hasRendered && previous !== undefined && previous !== value && !prefersReducedMotion()) {
        valueNode.animate([
          { opacity: 0.45, transform: 'translateY(3px)' },
          { opacity: 1, transform: 'translateY(0px)' }
        ], {
          duration: MOTION.fast,
          easing: MOTION.easeFast
        });
      }
      nextMetrics.set(label, value);
      cell.append(makeEl('span', 'mod-mw-metric__label', label), valueNode);
      refs.metrics.append(cell);
    });
    previousMetrics = nextMetrics;
  }

  function renderHourly(data) {
    const hours = selectNextHours(data, 24);
    refs.hourly.replaceChildren();
    hours.forEach((hour, index) => {
      const item = makeEl('div', 'mod-mw-hour');
      if (index === 0) item.classList.add('is-now');
      item.setAttribute('role', 'listitem');
      const label = makeEl('span', 'mod-mw-hour__time', index === 0 ? '现在' : hour.label);
      const icon = makeEl('span', 'mod-mw-hour__icon');
      icon.innerHTML = ICONS[hour.icon] || ICONS.cloudy;
      icon.setAttribute('aria-hidden', 'true');
      const temp = makeEl('strong', 'mod-mw-hour__temp', `${formatTemp(hour.temp)}°`);
      const rain = makeEl('span', 'mod-mw-hour__rain', hour.precipProb >= 20 ? `${hour.precipProb}%` : '');
      rain.setAttribute('aria-hidden', 'true');
      item.append(label, icon, temp, rain);
      refs.hourly.append(item);
    });
    if (!hours.length) refs.hourly.append(makeEl('p', 'mod-mw-empty', '暂无逐小时数据'));
  }

  function renderDaily(data) {
    const days = data.daily.slice(0, 7);
    const minAll = Math.min(...days.map((day) => day.min));
    const maxAll = Math.max(...days.map((day) => day.max));
    const span = Math.max(1, maxAll - minAll);
    const nextDaily = new Map();
    refs.daily.replaceChildren();
    days.forEach((day, index) => {
      const row = makeEl('div', 'mod-mw-day');
      const name = makeEl('span', 'mod-mw-day__name', formatDayLabel(day.date, index));
      const icon = makeEl('span', 'mod-mw-day__icon');
      icon.innerHTML = ICONS[day.icon] || ICONS.cloudy;
      icon.setAttribute('aria-hidden', 'true');
      icon.title = day.desc;
      const rain = makeEl('span', 'mod-mw-day__rain', `${day.precipProb}%`);
      const low = makeEl('span', 'mod-mw-day__low', `${formatTemp(day.min)}°`);
      const high = makeEl('span', 'mod-mw-day__high', `${formatTemp(day.max)}°`);
      const track = makeEl('span', 'mod-mw-day__track');
      track.setAttribute('aria-hidden', 'true');
      const fill = makeEl('i', 'mod-mw-day__fill');
      const lo = Math.max(0, Math.min(100, ((day.min - minAll) / span) * 100));
      const hi = Math.max(0, Math.min(100, ((day.max - minAll) / span) * 100));
      fill.style.setProperty('--mw-lo', `${lo.toFixed(1)}%`);
      fill.style.setProperty('--mw-hi', `${hi.toFixed(1)}%`);
      track.append(fill);
      const stack = makeEl('span', 'mod-mw-day__stack');
      stack.append(icon, rain);
      row.append(name, stack, low, track, high);
      refs.daily.append(row);

      const previous = previousDaily.get(day.date);
      if (hasRendered && previous && !prefersReducedMotion()) {
        const newWidth = Math.max(0.5, hi - lo);
        const oldWidth = Math.max(0.5, previous.hi - previous.lo);
        const dx = ((previous.lo - lo) / newWidth) * 100;
        const sx = oldWidth / newWidth;
        if (Math.abs(dx) > 0.5 || Math.abs(sx - 1) > 0.01) {
          fill.animate([
            { transformOrigin: 'left center', transform: `translateX(${dx.toFixed(2)}%) scaleX(${sx.toFixed(3)})` },
            { transformOrigin: 'left center', transform: 'translateX(0%) scaleX(1)' }
          ], {
            duration: MOTION.standard,
            easing: MOTION.easeStandard
          });
        }
      }
      nextDaily.set(day.date, { lo, hi });
    });
    previousDaily = nextDaily;
  }

  function render(data, result = {}) {
    if (!data?.current) return;
    const source = result.source || (data.simulated ? 'fallback' : 'live');
    const c = data.current;
    const location = data.location || WEATHER_LOCATION;
    root.dataset.source = source;
    root.dataset.locationSource = location.source || 'default';
    refs.place.textContent = formatLocationLabel(location) || WEATHER_LOCATION.city;
    setTempValue(c.temp);
    refs.desc.textContent = c.desc;
    refs.icon.innerHTML = ICONS[c.icon] || ICONS.cloudy;
    const previousBadgeSource = refs.badge.dataset.source;
    refs.badge.textContent = sourceText(source);
    refs.badge.dataset.source = source;
    if (previousBadgeSource && previousBadgeSource !== source) pulseBadge();
    const today = data.daily[0] || {};
    refs.range.textContent = `今日 ${formatTemp(today.min)}° ~ ${formatTemp(today.max)}°`;
    refs.sunrise.textContent = formatSunTime(data.sunrise);
    refs.sunset.textContent = formatSunTime(data.sunset);
    const stamp = result.fetchedAt || 0;
    if (source === 'fallback') {
      refs.updated.textContent = '离线模拟 · 暂无网络数据';
    } else if (source === 'cache') {
      refs.updated.textContent = stamp ? `缓存于 ${formatWeatherTime(stamp)}` : '缓存数据';
    } else {
      refs.updated.textContent = stamp ? `更新于 ${formatWeatherTime(stamp)}` : '实时数据';
    }
    const locationNote = location.source === 'default' ? '默认杭州（IP 定位不可用）' : '按网络 IP 定位';
    refs.foot.textContent = source === 'fallback'
      ? `Open-Meteo 暂时不可用 · 当前为离线模拟数据 · ${locationNote} · 15 分钟缓存`
      : `Open-Meteo · ${locationNote} · ${source === 'cache' ? '缓存数据' : '实时数据'} · 15 分钟缓存`;
    renderMetrics(data);
    renderHourly(data);
    renderDaily(data);
    hasRendered = true;
  }

  async function load({ force = false, cachedFirst = true } = {}) {
    if (disposed || loading) return;
    const request = ++requestId;
    if (!force && cachedFirst) {
      const cached = readWeatherCache();
      if (cached) render(cached.data, { source: 'cache', fetchedAt: cached.fetchedAt });
    }
    setLoading(true);
    try {
      const result = await fetchWeather({ force });
      if (disposed || request !== requestId) return;
      render(result.data, result);
      ctx.onWeather?.(result);
    } finally {
      if (!disposed && request === requestId) {
        setLoading(false);
      }
    }
  }

  refs.refresh.addEventListener('click', () => {
    if (loading) return;
    load({ force: true, cachedFirst: false });
  });

  const initialCache = readWeatherCache();
  if (initialCache) {
    render(initialCache.data, { source: 'cache', fetchedAt: initialCache.fetchedAt });
    load({ force: false, cachedFirst: false });
  } else {
    load({ force: false, cachedFirst: false });
  }

  return function cleanup() {
    disposed = true;
    requestId += 1;
    if (tempFrame) {
      cancelAnimationFrame(tempFrame);
      tempFrame = 0;
    }
    cancelWeatherFetch();
  };
}
