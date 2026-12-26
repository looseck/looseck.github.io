import { readJSON, writeJSON } from '../../shared/storage.js';

export const id = 'cooling';
export const title = '基地冷却核心';
export const status = 'available';

const STATE_KEY = 'mod-cooling-state-v1';
const WEATHER_CACHE_KEY = 'mod-cooling-weather-v1';
const PRICE_KEY = 'mod-electricity-price-v1';
const DEFAULT_PRICE = 0.538;
const WEATHER_TTL_MS = 15 * 60 * 1000;
const WEATHER_TIMEOUT_MS = 8000;
const LOCATION = Object.freeze({ city: '杭州', latin: 'HANGZHOU', lat: 30.2741, lon: 120.1551 });
const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=30.2741&longitude=120.1551' +
  '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m' +
  '&timezone=Asia%2FShanghai&forecast_days=1';

const MIN_TEMP = 16;
const MAX_TEMP = 30;

const MODES = Object.freeze({
  cool: { label: '制冷', short: 'COOL' },
  heat: { label: '制热', short: 'HEAT' },
  dry: { label: '除湿', short: 'DRY' },
  fan: { label: '送风', short: 'FAN' }
});

const MODE_ALIASES = Object.freeze({
  cool: 'cool', cold: 'cool', 制冷: 'cool', 冷: 'cool',
  heat: 'heat', hot: 'heat', 制热: 'heat', 热: 'heat',
  dry: 'dry', dehumidify: 'dry', 除湿: 'dry', 干: 'dry',
  fan: 'fan', wind: 'fan', 送风: 'fan', 通风: 'fan'
});

const FAN_LABELS = ['', '静音', '低速', '中速', '高速'];
const FAN_MULT = [0, 0.86, 1, 1.12, 1.3];
const FAN_ALIASES = Object.freeze({
  1: 1, silent: 1, quiet: 1, 静音: 1, 最低: 1,
  2: 2, low: 2, 低: 2, 低速: 2,
  3: 3, mid: 3, medium: 3, 中: 3, 中速: 3,
  4: 4, high: 4, max: 4, turbo: 4, strong: 4, 高: 4, 高速: 4, 最大: 4, 强力: 4
});

const SVG = {
  power: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6.7 6.9a8 8 0 1 0 10.6 0" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4.5V10h-5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5v5h3.6l4.4 3.5V6L7.6 9.5H4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 9.5v5h3.6l4.4 3.5V6L7.6 9.5H4z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m16 9.5 5 5M21 9.5l-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  cool: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.5v19M4.2 6.7l15.6 10.6M19.8 6.7 4.2 17.3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="m9.4 4 2.6 2.5L14.6 4M9.4 20l2.6-2.5 2.6 2.5M4.5 10.2l3.3-.8-.6-3.3M19.5 13.8l-3.3.8.6 3.3M4.5 13.8l3.3.8-.6 3.3M19.5 10.2l-3.3-.8.6-3.3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  heat: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.7"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  dry: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2s6 6.2 6 10.1a6 6 0 0 1-12 0c0-3.9 6-10.1 6-10.1z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 14.2c.3 1.4 1.3 2.3 2.7 2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  fan: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 8h9.8a2.8 2.8 0 1 0-2.8-2.8M3 12h14.3a2.5 2.5 0 1 1-2.5 2.5M3 16h6.8a2.5 2.5 0 1 1-2.5 2.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  swing: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 8h14M5 16h14M8 5l-3 3 3 3M16 13l3 3-3 3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  eco: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 19c8.5 0 14-5.6 14-14-8.5 0-14 5.6-14 14z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M5 19c2-4.7 5.1-8 9.4-10.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function fmtOne(value) {
  if (!Number.isFinite(value)) return '--';
  return (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, '');
}

function formatCost(value) {
  if (!Number.isFinite(value) || value <= 0) return '¥0.00';
  if (value < 0.01) return `¥${value.toFixed(3)}`;
  return `¥${value.toFixed(2)}`;
}

function formatTime(timestamp) {
  if (!timestamp) return '';
  try {
    return new Date(timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return '';
  }
}

function getSeasonalMode() {
  const month = new Date().getMonth() + 1;
  if (month >= 11 || month <= 2) return 'heat';
  if (month >= 6 && month <= 9) return 'cool';
  return 'fan';
}

function describeWeather(code) {
  if (code === 0) return { text: '晴', glyph: '☀' };
  if (code === 1) return { text: '晴间多云', glyph: '☀' };
  if (code === 2) return { text: '多云', glyph: '☁' };
  if (code === 3) return { text: '阴', glyph: '☁' };
  if (code === 45 || code === 48) return { text: '雾', glyph: '≋' };
  if (code >= 51 && code <= 57) return { text: '毛毛雨', glyph: '☂' };
  if (code >= 61 && code <= 67) return { text: '雨', glyph: '☂' };
  if (code >= 71 && code <= 77) return { text: '雪', glyph: '❄' };
  if (code >= 80 && code <= 82) return { text: '阵雨', glyph: '☂' };
  if (code >= 85 && code <= 86) return { text: '阵雪', glyph: '❄' };
  if (code >= 95) return { text: '雷雨', glyph: '⚡' };
  return { text: '多云', glyph: '☁' };
}

function buildSimulatedWeather() {
  const now = new Date();
  const month = now.getMonth();
  const hour = now.getHours() + now.getMinutes() / 60;
  const seasonal = [4, 6, 11, 17, 22, 26, 30, 30, 26, 20, 13, 7][month];
  const diurnal = Math.sin(((hour - 8) / 24) * Math.PI * 2) * 3;
  const temp = Math.round((seasonal + diurnal + ((now.getDate() % 5) - 2) * 0.4) * 10) / 10;
  const humidity = clamp(Math.round(62 - (temp - 15) * 0.8), 35, 88);
  const wind = Math.round((8 + Math.sin(now.getDate()) * 3) * 10) / 10;
  const info = describeWeather(2);
  return {
    temp,
    feels: Math.round((temp - wind * 0.06) * 10) / 10,
    humidity,
    wind,
    code: 2,
    desc: `${info.text} · 离线模拟`,
    glyph: info.glyph,
    observedAt: null,
    simulated: true
  };
}

function normalizeWeatherPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const temp = Number(raw.temp);
  const humidity = Number(raw.humidity);
  if (!Number.isFinite(temp) || !Number.isFinite(humidity)) return null;
  const code = Number.isFinite(Number(raw.code)) ? Number(raw.code) : 2;
  const info = describeWeather(code);
  return {
    temp: Math.round(temp * 10) / 10,
    feels: Number.isFinite(Number(raw.feels)) ? Math.round(Number(raw.feels) * 10) / 10 : temp,
    humidity: Math.round(clamp(humidity, 0, 100)),
    wind: Number.isFinite(Number(raw.wind)) ? Math.round(Number(raw.wind) * 10) / 10 : 0,
    code,
    desc: typeof raw.desc === 'string' && raw.desc ? raw.desc : info.text,
    glyph: info.glyph,
    observedAt: typeof raw.observedAt === 'string' ? raw.observedAt : null,
    simulated: Boolean(raw.simulated)
  };
}

function loadSettings() {
  const defaults = {
    temp: 26,
    mode: getSeasonalMode(),
    fan: 2,
    swing: true,
    eco: false,
    sound: true
  };
  const stored = readJSON(STATE_KEY, null);
  if (!stored || typeof stored !== 'object') return defaults;
  const temp = Number(stored.temp);
  const fan = Number(stored.fan);
  const mode = MODE_ALIASES[String(stored.mode || '').toLowerCase()] || defaults.mode;
  return {
    temp: Number.isFinite(temp) ? Math.round(clamp(temp, MIN_TEMP, MAX_TEMP)) : defaults.temp,
    mode,
    fan: Number.isFinite(fan) ? Math.round(clamp(fan, 1, 4)) : defaults.fan,
    swing: typeof stored.swing === 'boolean' ? stored.swing : defaults.swing,
    eco: typeof stored.eco === 'boolean' ? stored.eco : defaults.eco,
    sound: typeof stored.sound === 'boolean' ? stored.sound : defaults.sound
  };
}

function getPrice() {
  const stored = Number(readJSON(PRICE_KEY, DEFAULT_PRICE));
  if (!Number.isFinite(stored) || stored < 0.01 || stored > 20) return DEFAULT_PRICE;
  return stored;
}

const TEMPLATE = `
  <section class="mod-cooling-root" data-mode="cool" data-power="off" aria-label="基地冷却核心">
    <header class="mod-cooling-topbar">
      <p class="mod-cooling-kicker mod-cooling-kicker--bar">BASE_CLIMATE // LC-01 · 基地温控终端</p>
      <div class="mod-cooling-top-actions">
        <button class="mod-cooling-ghost-btn" id="mod-cooling-sound" type="button" aria-pressed="true">
          <span class="mod-cooling-ghost-btn__icon" id="mod-cooling-sound-icon">${SVG.soundOn}</span>
          <span id="mod-cooling-sound-label">音效 开</span>
        </button>
        <span class="mod-cooling-power-pill" id="mod-cooling-power-pill" data-state="standby" role="status">STANDBY</span>
      </div>
    </header>

    <div class="mod-cooling-grid">
      <section class="mod-cooling-stage" id="mod-cooling-stage" aria-label="空调机组视图">
        <canvas class="mod-cooling-airflow" id="mod-cooling-airflow" aria-hidden="true"></canvas>
        <span class="mod-cooling-stage__label">WALL_UNIT // LC-01</span>
        <div class="mod-cooling-stage__aura" aria-hidden="true"></div>

        <div class="mod-cooling-unit" id="mod-cooling-unit">
          <div class="mod-cooling-unit__brand">
            <span class="mod-cooling-unit__logo">LOOSECK</span>
            <span class="mod-cooling-unit__model">LC-01 / BASE COOLING</span>
          </div>
          <div class="mod-cooling-unit__screen">
            <span class="mod-cooling-unit__set-label">SET</span>
            <span class="mod-cooling-unit__digits" id="mod-cooling-unit-digits">26</span>
            <span class="mod-cooling-unit__deg">°C</span>
            <span class="mod-cooling-unit__mode" id="mod-cooling-unit-mode">COOL</span>
          </div>
          <div class="mod-cooling-unit__status">
            <span class="mod-cooling-led" aria-hidden="true"></span>
            <span class="mod-cooling-unit__status-text" id="mod-cooling-unit-status">OFFLINE</span>
          </div>
          <div class="mod-cooling-vent" id="mod-cooling-vent" aria-hidden="true">
            <span class="mod-cooling-vent__inner"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
          </div>
          <div class="mod-cooling-unit__boot" id="mod-cooling-boot" aria-hidden="true">SELF-CHECK // COOLANT PRESSURE OK</div>
          <div class="mod-cooling-unit__ice" aria-hidden="true"></div>
        </div>

        <div class="mod-cooling-stage__readout">
          <div class="mod-cooling-readout">
            <span class="mod-cooling-readout__label">室内温度</span>
            <strong class="mod-cooling-readout__value"><span id="mod-cooling-indoor-val">--.-</span><small>°C</small></strong>
          </div>
          <div class="mod-cooling-readout">
            <span class="mod-cooling-readout__label">目标温度</span>
            <strong class="mod-cooling-readout__value"><span id="mod-cooling-target-val">26</span><small>°C</small></strong>
          </div>
          <div class="mod-cooling-readout">
            <span class="mod-cooling-readout__label">舒适度</span>
            <strong class="mod-cooling-readout__value mod-cooling-readout__value--text" id="mod-cooling-comfort">待机</strong>
          </div>
        </div>
        <p class="mod-cooling-stage__hint" id="mod-cooling-hint">设备待机中，点击右侧电源启动。</p>
      </section>

      <aside class="mod-cooling-side">
        <section class="mod-cooling-card mod-cooling-controls" aria-label="温控面板">
          <div class="mod-cooling-controls__head">
            <span class="mod-cooling-card__kicker">CONTROL // 温控</span>
            <button class="mod-cooling-power" id="mod-cooling-power" type="button" aria-pressed="false" aria-label="开启空调">${SVG.power}</button>
          </div>

          <div class="mod-cooling-dial-wrap">
            <button class="mod-cooling-round-btn mod-cooling-round-btn--minus" id="mod-cooling-temp-down" type="button" aria-label="降低温度">−</button>
            <button class="mod-cooling-dial" id="mod-cooling-dial" type="button" role="slider" aria-label="设定温度，上下拖动或使用方向键调节" aria-valuemin="${MIN_TEMP}" aria-valuemax="${MAX_TEMP}" aria-valuenow="26">
              <span class="mod-cooling-dial__ticks" aria-hidden="true"></span>
              <span class="mod-cooling-dial__ring" aria-hidden="true"></span>
              <span class="mod-cooling-dial__face">
                <span class="mod-cooling-dial__caption">TARGET</span>
                <span class="mod-cooling-dial__temp" id="mod-cooling-dial-temp">26</span>
                <span class="mod-cooling-dial__unit">°C</span>
                <span class="mod-cooling-dial__drag" aria-hidden="true">↕ 拖动调温</span>
              </span>
            </button>
            <button class="mod-cooling-round-btn mod-cooling-round-btn--plus" id="mod-cooling-temp-up" type="button" aria-label="升高温度">+</button>
          </div>

          <div class="mod-cooling-preset-row">
            <button class="mod-cooling-preset" id="mod-cooling-eco-preset" type="button">26° 节能</button>
            <button class="mod-cooling-preset" id="mod-cooling-follow-outdoor" type="button">按室外调温</button>
          </div>

          <div class="mod-cooling-control-group">
            <div class="mod-cooling-control-label">模式 <small id="mod-cooling-mode-label">制冷</small></div>
            <div class="mod-cooling-mode-grid" role="group" aria-label="运行模式">
              <button class="mod-cooling-mode-btn" type="button" data-mode="cool" aria-pressed="false"><span class="mod-cooling-mode-btn__icon">${SVG.cool}</span><span>制冷</span></button>
              <button class="mod-cooling-mode-btn" type="button" data-mode="heat" aria-pressed="false"><span class="mod-cooling-mode-btn__icon">${SVG.heat}</span><span>制热</span></button>
              <button class="mod-cooling-mode-btn" type="button" data-mode="dry" aria-pressed="false"><span class="mod-cooling-mode-btn__icon">${SVG.dry}</span><span>除湿</span></button>
              <button class="mod-cooling-mode-btn" type="button" data-mode="fan" aria-pressed="false"><span class="mod-cooling-mode-btn__icon">${SVG.fan}</span><span>送风</span></button>
            </div>
          </div>

          <div class="mod-cooling-control-group">
            <div class="mod-cooling-control-label">风速 <small id="mod-cooling-fan-label">中速</small></div>
            <div class="mod-cooling-fan-grid" role="group" aria-label="风速">
              <button class="mod-cooling-fan-btn" type="button" data-fan="1" aria-pressed="false">静音</button>
              <button class="mod-cooling-fan-btn" type="button" data-fan="2" aria-pressed="false">低速</button>
              <button class="mod-cooling-fan-btn" type="button" data-fan="3" aria-pressed="false">中速</button>
              <button class="mod-cooling-fan-btn" type="button" data-fan="4" aria-pressed="false">高速</button>
            </div>
          </div>

          <div class="mod-cooling-toggle-row">
            <button class="mod-cooling-toggle" id="mod-cooling-swing" type="button" aria-pressed="true">
              <span class="mod-cooling-toggle__icon">${SVG.swing}</span><span>摆风</span><b id="mod-cooling-swing-state">开</b>
            </button>
            <button class="mod-cooling-toggle" id="mod-cooling-eco" type="button" aria-pressed="false">
              <span class="mod-cooling-toggle__icon">${SVG.eco}</span><span>节能</span><b id="mod-cooling-eco-state">关</b>
            </button>
          </div>
        </section>

        <section class="mod-cooling-card mod-cooling-weather" aria-label="实时天气">
          <div class="mod-cooling-weather__head">
            <div>
              <span class="mod-cooling-card__kicker">ENV_FEED // 实时天气</span>
              <h4 class="mod-cooling-weather__city">${LOCATION.city} · ${LOCATION.latin}</h4>
            </div>
            <button class="mod-cooling-icon-btn" id="mod-cooling-weather-refresh" type="button" aria-label="刷新实时天气" title="刷新天气">${SVG.refresh}</button>
          </div>
          <div class="mod-cooling-weather__main">
            <span class="mod-cooling-weather__glyph" id="mod-cooling-weather-glyph" aria-hidden="true">☀</span>
            <div class="mod-cooling-weather__read">
              <div class="mod-cooling-weather__temp"><span id="mod-cooling-weather-temp">--</span><small>°C</small></div>
              <div class="mod-cooling-weather__desc" id="mod-cooling-weather-desc">正在同步…</div>
            </div>
            <span class="mod-cooling-weather__badge" id="mod-cooling-weather-badge" data-source="loading">SYNC</span>
          </div>
          <div class="mod-cooling-weather__facts">
            <div><span>体感</span><strong id="mod-cooling-weather-feels">--°</strong></div>
            <div><span>湿度</span><strong id="mod-cooling-weather-humidity">--%</strong></div>
            <div><span>风速</span><strong id="mod-cooling-weather-wind">-- km/h</strong></div>
          </div>
          <div class="mod-cooling-weather__foot">
            <span id="mod-cooling-weather-updated">等待同步</span>
            <span>OPEN-METEO · 15 MIN CACHE</span>
          </div>
        </section>
      </aside>
    </div>

    <div class="mod-cooling-bottom">
      <section class="mod-cooling-card mod-cooling-energy" aria-label="功耗与电费估算">
        <div class="mod-cooling-energy__head">
          <div>
            <span class="mod-cooling-card__kicker">POWER_EST // 功耗估算</span>
            <h4 class="mod-cooling-energy__title">实时能耗</h4>
          </div>
          <span class="mod-cooling-energy__load" id="mod-cooling-load-label">待机</span>
        </div>
        <div class="mod-cooling-energy__metrics">
          <div class="mod-cooling-energy__metric"><span>当前功率</span><strong><span id="mod-cooling-watts-val">0</span><small>W</small></strong></div>
          <div class="mod-cooling-energy__metric"><span>本次耗电</span><strong><span id="mod-cooling-kwh-val">0.000</span><small>度</small></strong></div>
          <div class="mod-cooling-energy__metric"><span>本次电费</span><strong id="mod-cooling-session-cost">¥0.00</strong></div>
          <div class="mod-cooling-energy__metric"><span>连续 8 小时</span><strong id="mod-cooling-eight-cost">¥0.00</strong></div>
        </div>
        <div class="mod-cooling-loadbar" aria-hidden="true"><span id="mod-cooling-load-fill"></span></div>
        <div class="mod-cooling-energy__foot">
          <span>电价沿用「电费管家」设置</span>
          <span id="mod-cooling-price-note">¥0.538 / 度</span>
        </div>
      </section>

      <section class="mod-cooling-card mod-cooling-console" aria-label="控制台指令">
        <div class="mod-cooling-console__head">
          <span class="mod-cooling-card__kicker">SYSTEM_CONSOLE // 控制台</span>
          <span class="mod-cooling-console__tag">LC-01 CLI</span>
        </div>
        <div class="mod-cooling-console__log" id="mod-cooling-console-log" role="log" aria-live="polite" aria-label="控制台输出"></div>
        <div class="mod-cooling-console__chips" aria-label="快捷指令">
          <button type="button" data-cmd="ac on 26">ac on 26</button>
          <button type="button" data-cmd="ac eco">ac eco</button>
          <button type="button" data-cmd="weather">weather</button>
          <button type="button" data-cmd="help">help</button>
        </div>
        <form class="mod-cooling-console__form" id="mod-cooling-console-form">
          <span class="mod-cooling-console__prompt" aria-hidden="true">base@cooling:~$</span>
          <input class="mod-cooling-console__input" id="mod-cooling-console-input" type="text" name="command" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="输入指令，例如 ac on 26" aria-label="输入控制台指令">
          <button class="mod-cooling-console__send" type="submit">RUN</button>
        </form>
      </section>
    </div>
  </section>
`;

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const $$ = (selector) => Array.from(container.querySelectorAll(selector));
  const refs = {
    root: $('.mod-cooling-root'),
    stage: $('#mod-cooling-stage'),
    unit: $('#mod-cooling-unit'),
    vent: $('#mod-cooling-vent'),
    airflow: $('#mod-cooling-airflow'),
    powerPill: $('#mod-cooling-power-pill'),
    sound: $('#mod-cooling-sound'),
    soundIcon: $('#mod-cooling-sound-icon'),
    soundLabel: $('#mod-cooling-sound-label'),
    unitDigits: $('#mod-cooling-unit-digits'),
    unitMode: $('#mod-cooling-unit-mode'),
    unitStatus: $('#mod-cooling-unit-status'),
    boot: $('#mod-cooling-boot'),
    indoorVal: $('#mod-cooling-indoor-val'),
    targetVal: $('#mod-cooling-target-val'),
    comfort: $('#mod-cooling-comfort'),
    hint: $('#mod-cooling-hint'),
    power: $('#mod-cooling-power'),
    dial: $('#mod-cooling-dial'),
    dialTemp: $('#mod-cooling-dial-temp'),
    tempDown: $('#mod-cooling-temp-down'),
    tempUp: $('#mod-cooling-temp-up'),
    ecoPreset: $('#mod-cooling-eco-preset'),
    followOutdoor: $('#mod-cooling-follow-outdoor'),
    modeLabel: $('#mod-cooling-mode-label'),
    fanLabel: $('#mod-cooling-fan-label'),
    swing: $('#mod-cooling-swing'),
    swingState: $('#mod-cooling-swing-state'),
    eco: $('#mod-cooling-eco'),
    ecoState: $('#mod-cooling-eco-state'),
    weatherRefresh: $('#mod-cooling-weather-refresh'),
    weatherGlyph: $('#mod-cooling-weather-glyph'),
    weatherTemp: $('#mod-cooling-weather-temp'),
    weatherDesc: $('#mod-cooling-weather-desc'),
    weatherBadge: $('#mod-cooling-weather-badge'),
    weatherFeels: $('#mod-cooling-weather-feels'),
    weatherHumidity: $('#mod-cooling-weather-humidity'),
    weatherWind: $('#mod-cooling-weather-wind'),
    weatherUpdated: $('#mod-cooling-weather-updated'),
    loadLabel: $('#mod-cooling-load-label'),
    wattsVal: $('#mod-cooling-watts-val'),
    kwhVal: $('#mod-cooling-kwh-val'),
    sessionCost: $('#mod-cooling-session-cost'),
    eightCost: $('#mod-cooling-eight-cost'),
    loadFill: $('#mod-cooling-load-fill'),
    priceNote: $('#mod-cooling-price-note'),
    consoleLog: $('#mod-cooling-console-log'),
    consoleForm: $('#mod-cooling-console-form'),
    consoleInput: $('#mod-cooling-console-input'),
    modeButtons: $$('.mod-cooling-mode-btn[data-mode]'),
    fanButtons: $$('[data-fan]'),
    chips: $$('[data-cmd]')
  };

  const controller = new AbortController();
  const { signal } = controller;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let disposed = false;

  const settings = loadSettings();
  const state = {
    ...settings,
    power: false,
    absolute: false,
    indoor: null,
    energyKwh: 0
  };
  let pricePerKwh = getPrice();
  let weatherSource = 'fallback';
  let weatherUpdatedAt = 0;
  let weatherLoading = false;
  let weatherAbort = null;
  let weatherSpinTimer = 0;
  let bootTimer = 0;
  let tickTimer = 0;
  let weatherPayload = buildSimulatedWeather();
  let history = [];
  let historyIndex = -1;
  let consoleSeenCount = 0;

  /* ---------------- Weather ---------------- */

  function applyWeather(payload, source, updatedAt = Date.now()) {
    const normalized = normalizeWeatherPayload(payload);
    if (!normalized) return;
    weatherPayload = normalized;
    weatherSource = source;
    weatherUpdatedAt = updatedAt;
    if (state.indoor === null) {
      state.indoor = clamp(normalized.temp + (normalized.temp <= 12 ? 12 : 8), 16, 32);
    }
    renderWeather();
    updateDynamic();
  }

  function renderWeather() {
    const w = weatherPayload;
    refs.weatherGlyph.textContent = w.glyph;
    refs.weatherTemp.textContent = fmtOne(w.temp);
    refs.weatherDesc.textContent = w.desc;
    refs.weatherFeels.textContent = `${fmtOne(w.feels)}°`;
    refs.weatherHumidity.textContent = `${w.humidity}%`;
    refs.weatherWind.textContent = `${fmtOne(w.wind)} km/h`;
    const sourceLabel = weatherSource === 'live' ? 'LIVE' : weatherSource === 'cache' ? 'CACHE' : 'SIM';
    refs.weatherBadge.textContent = weatherLoading ? 'SYNC' : sourceLabel;
    refs.weatherBadge.dataset.source = weatherLoading ? 'loading' : weatherSource;
    refs.weatherUpdated.textContent =
      weatherSource === 'fallback'
        ? '离线模拟 · 暂无网络数据'
        : `更新于 ${formatTime(weatherUpdatedAt)}${weatherSource === 'cache' ? ' · 缓存' : ''}`;
  }

  function readWeatherCache() {
    const cached = readJSON(WEATHER_CACHE_KEY, null);
    if (!cached || typeof cached !== 'object' || !cached.data) return null;
    const data = normalizeWeatherPayload(cached.data);
    if (!data) return null;
    const fetchedAt = Number(cached.fetchedAt) || 0;
    return { data, fetchedAt };
  }

  async function fetchWeather(force = false) {
    if (weatherLoading || disposed) return;
    if (weatherAbort) weatherAbort.abort();
    weatherLoading = true;
    refs.weatherRefresh.classList.add('is-spinning');
    refs.weatherRefresh.setAttribute('aria-busy', 'true');
    renderWeather();

    const abort = new AbortController();
    weatherAbort = abort;
    const timeout = window.setTimeout(() => abort.abort(), WEATHER_TIMEOUT_MS);

    try {
      const response = await fetch(WEATHER_URL, {
        signal: abort.signal,
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();
      const current = json?.current;
      if (!current || !Number.isFinite(Number(current.temperature_2m))) {
        throw new Error('天气数据格式异常');
      }
      const code = Number(current.weather_code);
      const info = describeWeather(code);
      const payload = {
        temp: Number(current.temperature_2m),
        feels: Number(current.apparent_temperature),
        humidity: Number(current.relative_humidity_2m),
        wind: Number(current.wind_speed_10m),
        code: Number.isFinite(code) ? code : 2,
        desc: info.text,
        observedAt: current.time || null,
        simulated: false
      };
      if (disposed) return;
      applyWeather(payload, 'live', Date.now());
      writeJSON(WEATHER_CACHE_KEY, { fetchedAt: Date.now(), data: weatherPayload });
      logLine(`[WEATHER] ${LOCATION.city}实时天气已同步 · ${fmtOne(weatherPayload.temp)}°C ${weatherPayload.desc} · 湿度 ${weatherPayload.humidity}%`, 'ok');
    } catch (error) {
      if (disposed || abort.signal.aborted && disposed) return;
      const timedOut = error?.name === 'AbortError';
      const hasCache = weatherSource === 'cache' || weatherSource === 'live';
      if (!hasCache) {
        weatherSource = 'fallback';
        weatherPayload = buildSimulatedWeather();
        if (state.indoor === null) {
          state.indoor = clamp(weatherPayload.temp + (weatherPayload.temp <= 12 ? 12 : 8), 16, 32);
        }
      }
      renderWeather();
      updateDynamic();
      logLine(`[WARN] 天气同步失败${timedOut ? '（超时）' : ''}，${hasCache ? '沿用缓存数据' : '切换离线模拟'}。`, 'warn');
    } finally {
      if (weatherAbort === abort) weatherAbort = null;
      window.clearTimeout(timeout);
      weatherLoading = false;
      if (!disposed) {
        refs.weatherRefresh.classList.remove('is-spinning');
        refs.weatherRefresh.removeAttribute('aria-busy');
        renderWeather();
      }
    }
  }

  function initWeather() {
    const cached = readWeatherCache();
    if (cached) {
      applyWeather(cached.data, 'cache', cached.fetchedAt);
      const fresh = Date.now() - cached.fetchedAt < WEATHER_TTL_MS;
      if (fresh) return;
      fetchWeather(true);
      return;
    }
    weatherSource = 'fallback';
    weatherPayload = buildSimulatedWeather();
    applyWeather(weatherPayload, 'fallback', 0);
    fetchWeather(false);
  }

  /* ---------------- Audio ---------------- */

  const audio = (() => {
    let ctx = null;
    let noise = null;
    let filter = null;
    let humGain = null;
    let osc = null;
    let oscGain = null;
    let built = false;

    function ensureContext() {
      if (!state.sound) return null;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        if (!ctx) ctx = new Ctor();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
      } catch {
        return null;
      }
    }

    function buildHum() {
      const c = ensureContext();
      if (!c || built) return c;
      try {
        const len = Math.floor(c.sampleRate * 1.5);
        const buffer = c.createBuffer(1, len, c.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;

        noise = c.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 180;

        humGain = c.createGain();
        humGain.gain.value = 0.0001;

        noise.connect(filter);
        filter.connect(humGain);
        humGain.connect(c.destination);
        noise.start();

        osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 58;
        oscGain = c.createGain();
        oscGain.gain.value = 0.0001;
        osc.connect(oscGain);
        oscGain.connect(c.destination);
        osc.start();
        built = true;
      } catch {
        built = false;
      }
      return c;
    }

    function click(freq = 620) {
      if (!state.sound) return;
      const c = ensureContext();
      if (!c) return;
      try {
        const t = c.currentTime;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t);
        o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.055);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.035, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
        o.connect(g);
        g.connect(c.destination);
        o.start(t);
        o.stop(t + 0.09);
      } catch {}
    }

    function updateHum() {
      if (!built || !ctx) return;
      const active = state.power && state.sound && !document.hidden;
      const t = ctx.currentTime;
      const modeFactor = state.mode === 'fan' ? 0.5 : state.mode === 'dry' ? 0.65 : state.mode === 'heat' ? 1.05 : 1;
      const level = active ? (state.absolute ? 0.05 : 0.022 + state.fan * 0.0075) * modeFactor * (state.eco ? 0.8 : 1) : 0.0001;
      try {
        humGain.gain.setTargetAtTime(level, t, 0.18);
        filter.frequency.setTargetAtTime(state.mode === 'heat' ? 240 : state.mode === 'fan' ? 300 : 140 + state.fan * 40, t, 0.2);
        oscGain.gain.setTargetAtTime(active ? 0.004 + state.fan * 0.0012 : 0.0001, t, 0.2);
        osc.frequency.setTargetAtTime(48 + state.fan * 5 + (state.absolute ? 8 : 0), t, 0.2);
      } catch {}
    }

    function startHum() {
      if (!state.sound) return;
      buildHum();
      updateHum();
    }

    function stopHum() {
      if (!built || !ctx) return;
      try {
        const t = ctx.currentTime;
        humGain.gain.setTargetAtTime(0.0001, t, 0.12);
        oscGain.gain.setTargetAtTime(0.0001, t, 0.12);
      } catch {}
    }

    function setHidden(hidden) {
      if (!ctx) return;
      try {
        if (hidden) {
          updateHum();
        } else {
          if (state.sound) ctx.resume().catch(() => {});
          updateHum();
        }
      } catch {}
    }

    function destroy() {
      try {
        if (noise) noise.stop();
        if (osc) osc.stop();
      } catch {}
      try {
        if (ctx) ctx.close();
      } catch {}
      ctx = null;
      built = false;
    }

    return { click, startHum, stopHum, updateHum, setHidden, destroy };
  })();

  /* ---------------- Power / energy ---------------- */

  function calcPower() {
    if (!state.power) return { watts: 0, loadPct: 0 };
    const rated = { cool: 1100, heat: 1350, dry: 460, fan: 75 }[state.mode] || 1100;
    let factor;
    if (state.mode === 'cool') {
      factor = 0.62 + (26 - state.temp) * 0.045;
    } else if (state.mode === 'heat') {
      factor = 0.72 + (state.temp - 20) * 0.035;
    } else if (state.mode === 'dry') {
      factor = 0.7;
    } else {
      factor = 1;
    }
    let loadPct = factor * 100 * FAN_MULT[state.fan];
    if (state.eco) loadPct = Math.min(loadPct, 68);
    if (state.absolute) loadPct *= 1.35;
    loadPct = Math.round(clamp(loadPct, 12, 100));
    return { watts: Math.round((rated * loadPct) / 100), loadPct };
  }

  function ambientTemp() {
    const outdoor = weatherPayload.temp;
    const offset = outdoor <= 12 ? 14 : outdoor >= 28 ? -3 : 8;
    return clamp(outdoor + offset, 12, 33);
  }

  function comfortLabel() {
    const indoor = state.indoor ?? ambientTemp();
    if (state.power && Math.abs(indoor - state.temp) <= 0.7) return '已达标';
    if (indoor < 19) return '偏冷';
    if (indoor < 21) return '偏凉';
    if (indoor <= 26) return '舒适';
    if (indoor <= 28) return '偏暖';
    return '偏热';
  }

  function hintText() {
    const w = weatherPayload;
    if (!state.power) {
      if (w.temp <= 12) {
        return state.mode === 'heat'
          ? `室外 ${fmtOne(w.temp)}°C，基地偏冷，可直接启动「制热」。`
          : `室外 ${fmtOne(w.temp)}°C，基地偏冷，可切到「制热」后启动。`;
      }
      if (w.temp >= 28) {
        return state.mode === 'cool'
          ? `室外 ${fmtOne(w.temp)}°C，可直接启动「制冷」快速降温。`
          : `室外 ${fmtOne(w.temp)}°C，可切到「制冷」后启动。`;
      }
      return '设备待机中，点击右侧电源启动。';
    }
    if (state.absolute) return '绝对零度协议运行中：结霜加深、压缩机超频，注意能耗。';
    if (state.mode === 'cool' && w.temp < state.temp) {
      return `室外 ${fmtOne(w.temp)}°C 已低于目标温度，制冷效率会下降。`;
    }
    if (state.mode === 'heat' && w.temp > state.temp) {
      return `室外 ${fmtOne(w.temp)}°C 已高于目标温度，制热效率会下降。`;
    }
    const delta = state.temp - state.indoor;
    if (Math.abs(delta) > 0.8) {
      return `${MODES[state.mode].label}运行中 · ${delta > 0 ? '升温' : '降温'}至 ${state.temp}°C · ${FAN_LABELS[state.fan]}风`;
    }
    return `${MODES[state.mode].label}运行稳定${state.eco ? ' · 节能模式生效' : ''}。`;
  }

  /* ---------------- Rendering ---------------- */

  function render() {
    const mode = MODES[state.mode] || MODES.cool;
    refs.root.dataset.power = state.power ? 'on' : 'off';
    refs.root.dataset.mode = state.mode;
    const frost = state.power && (state.absolute || (state.mode === 'cool' && state.temp <= 18));
    refs.root.classList.toggle('is-frost', frost);
    refs.root.classList.toggle('is-absolute', state.power && state.absolute);
    refs.root.classList.toggle('is-swinging', state.power && state.swing);
    const dialProgress = ((state.temp - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)) * 100;
    refs.root.style.setProperty('--dial-progress', String(Math.round(dialProgress)));

    refs.power.setAttribute('aria-pressed', String(state.power));
    refs.power.setAttribute('aria-label', state.power ? '关闭空调' : '开启空调');
    refs.powerPill.textContent = state.power ? (state.absolute ? 'OVERDRIVE' : 'RUNNING') : 'STANDBY';
    refs.powerPill.dataset.state = state.power ? (state.absolute ? 'absolute' : 'running') : 'standby';

    refs.sound.setAttribute('aria-pressed', String(state.sound));
    refs.soundIcon.innerHTML = state.sound ? SVG.soundOn : SVG.soundOff;
    refs.soundLabel.textContent = state.sound ? '音效 开' : '音效 关';

    refs.unitDigits.textContent = String(state.temp).padStart(2, '0');
    refs.unitMode.textContent = state.absolute ? 'ABS' : mode.short;
    refs.unitStatus.textContent = !state.power
      ? 'OFFLINE'
      : refs.root.classList.contains('is-booting')
        ? 'BOOTING'
        : state.absolute
          ? 'OVERDRIVE'
          : `${mode.label} · ${FAN_LABELS[state.fan]}`;

    refs.dialTemp.textContent = String(state.temp);
    refs.dial.setAttribute('aria-valuenow', String(state.temp));
    refs.dial.setAttribute('aria-valuetext', `${state.temp} 摄氏度`);
    refs.targetVal.textContent = String(state.temp);

    refs.modeLabel.textContent = mode.label;
    refs.fanLabel.textContent = FAN_LABELS[state.fan];
    refs.modeButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode));
    });
    refs.fanButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.fan) === state.fan));
    });
    refs.swing.setAttribute('aria-pressed', String(state.swing));
    refs.swingState.textContent = state.swing ? '开' : '关';
    refs.eco.setAttribute('aria-pressed', String(state.eco));
    refs.ecoState.textContent = state.eco ? '开' : '关';
    refs.priceNote.textContent = `¥${pricePerKwh.toFixed(3)} / 度`;
  }

  function updateDynamic() {
    const { watts, loadPct } = calcPower();
    const indoor = state.indoor ?? ambientTemp();
    refs.indoorVal.textContent = fmtOne(indoor);
    refs.comfort.textContent = comfortLabel();
    refs.hint.textContent = hintText();
    refs.wattsVal.textContent = String(watts);
    refs.kwhVal.textContent = state.energyKwh.toFixed(3);
    const sessionCost = state.energyKwh * pricePerKwh;
    refs.sessionCost.textContent = formatCost(sessionCost);
    const eightCost = (watts / 1000) * 8 * pricePerKwh;
    refs.eightCost.textContent = state.power ? formatCost(eightCost) : '¥0.00';
    refs.loadLabel.textContent = !state.power ? '待机' : state.absolute ? 'OVERDRIVE' : state.eco ? 'ECO' : `${loadPct}%`;
    refs.loadFill.style.width = `${state.power ? loadPct : 0}%`;
    refs.root.style.setProperty('--load-pct', String(state.power ? loadPct : 0));
  }

  function commit({ persist = true } = {}) {
    if (persist) saveSettings();
    render();
    updateDynamic();
    audio.updateHum();
    ensureAirLoop();
  }

  function saveSettings() {
    writeJSON(STATE_KEY, {
      temp: state.temp,
      mode: state.mode,
      fan: state.fan,
      swing: state.swing,
      eco: state.eco,
      sound: state.sound
    });
  }

  /* ---------------- Actions ---------------- */

  function setTemp(next, { silent = false } = {}) {
    const value = Math.round(clamp(Number(next), MIN_TEMP, MAX_TEMP));
    if (!Number.isFinite(value)) return false;
    if (state.temp === value) return false;
    state.temp = value;
    if (state.absolute) state.absolute = false;
    if (!silent) audio.click(560 + (value - MIN_TEMP) * 8);
    commit();
    return true;
  }

  function stepTemp(delta) {
    if (setTemp(state.temp + delta)) {
      // setTemp already plays a click; keep the call single-source.
    }
  }

  function powerOn({ silent = false } = {}) {
    if (state.power) return;
    state.power = true;
    if (!silent) audio.click(480);
    refs.root.classList.add('is-booting');
    window.clearTimeout(bootTimer);
    const bootMs = reduceMotion.matches ? 0 : 1050;
    if (bootMs > 0) {
      bootTimer = window.setTimeout(() => {
        if (disposed) return;
        refs.root.classList.remove('is-booting');
        render();
        measureVent();
      }, bootMs);
    } else {
      refs.root.classList.remove('is-booting');
    }
    commit();
    audio.startHum();
    if (!silent) logLine(`[SYS] 机组启动 · ${MODES[state.mode].label} ${state.temp}°C · ${FAN_LABELS[state.fan]}风`, 'ok');
  }

  function powerOff({ silent = false } = {}) {
    if (!state.power) return;
    state.power = false;
    state.absolute = false;
    refs.root.classList.remove('is-booting');
    window.clearTimeout(bootTimer);
    if (!silent) audio.click(300);
    commit();
    audio.stopHum();
    if (!silent) logLine('[SYS] 机组关闭 · 进入待机', 'info');
  }

  function toggleAbsolute(force) {
    const next = typeof force === 'boolean' ? force : !state.absolute;
    if (next) {
      state.absolute = true;
      state.mode = 'cool';
      state.fan = 4;
      state.eco = false;
      state.temp = 16;
      if (!state.power) powerOn({ silent: true });
      refs.root.classList.add('is-absolute');
      audio.click(980);
      commit();
      return true;
    }
    if (!state.absolute) return false;
    state.absolute = false;
    audio.click(420);
    commit();
    return true;
  }

  function togglePower() {
    if (state.power) powerOff();
    else powerOn();
  }

  function setMode(mode) {
    if (!MODES[mode] || state.mode === mode) return false;
    state.mode = mode;
    state.absolute = false;
    audio.click(540);
    commit();
    return true;
  }

  function setFan(fan) {
    const value = Math.round(Number(fan));
    if (!Number.isFinite(value) || value < 1 || value > 4 || state.fan === value) return false;
    state.fan = value;
    state.absolute = false;
    audio.click(600 + value * 40);
    commit();
    return true;
  }

  function setSwing(next) {
    const value = typeof next === 'boolean' ? next : !state.swing;
    if (state.swing === value) return false;
    state.swing = value;
    audio.click(value ? 700 : 520);
    commit();
    return true;
  }

  function setEco(next, { silent = false } = {}) {
    const value = typeof next === 'boolean' ? next : !state.eco;
    if (state.eco === value) return false;
    state.eco = value;
    if (!silent) audio.click(value ? 760 : 500);
    commit();
    return true;
  }

  function toggleSound() {
    state.sound = !state.sound;
    if (state.sound) {
      audio.click(700);
      if (state.power) audio.startHum();
    } else {
      audio.stopHum();
    }
    commit();
  }

  function applyFollowOutdoor() {
    const w = weatherPayload;
    const temp = w.temp;
    if (temp <= 18) {
      state.mode = 'heat';
      state.temp = clamp(Math.round(temp + 22), 20, 26);
    } else if (temp >= 27) {
      state.mode = 'cool';
      state.temp = 26;
    } else {
      state.mode = 'fan';
      state.temp = 24;
    }
    state.eco = true;
    state.absolute = false;
    if (!state.power) powerOn({ silent: true });
    audio.click(680);
    commit();
    logLine(`[WEATHER] 按室外 ${fmtOne(temp)}°C 调温 → ${MODES[state.mode].label} ${state.temp}°C · 节能`, 'ok');
  }

  function applyEcoPreset() {
    state.temp = 26;
    state.eco = true;
    state.absolute = false;
    if (state.mode !== 'heat' && state.mode !== 'cool') state.mode = 'cool';
    if (!state.power) powerOn({ silent: true });
    audio.click(740);
    commit();
    logLine(`[SYS] 已切换 26°C 节能方案 · ${MODES[state.mode].label} · 功率上限 68%`, 'ok');
  }

  /* ---------------- Console ---------------- */

  function logLine(text, tone = '') {
    if (!refs.consoleLog) return;
    const row = document.createElement('div');
    row.className = `mod-cooling-console__line${tone ? ` mod-cooling-console__line--${tone}` : ''}`;
    const time = document.createElement('span');
    time.className = 'mod-cooling-console__time';
    time.textContent = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const body = document.createElement('span');
    body.className = 'mod-cooling-console__text';
    body.textContent = text;
    row.append(time, body);
    refs.consoleLog.append(row);
    while (refs.consoleLog.children.length > 80) {
      refs.consoleLog.firstElementChild?.remove();
    }
    refs.consoleLog.scrollTop = refs.consoleLog.scrollHeight;
  }

  function helpLines() {
    return [
      '可用指令：',
      '  ac on [16-30]        开机 / 开机并设定温度',
      '  ac off               关机',
      '  ac <16-30>           设定温度',
      '  ac mode cool|heat|dry|fan',
      '  ac fan 1-4           风速（1 静音 ~ 4 高速）',
      '  ac swing on|off      摆风开关',
      '  ac eco on|off        节能模式',
      '  ac absolute          绝对零度彩蛋（再次输入关闭）',
      '  weather [refresh]    查看 / 刷新实时天气',
      '  status               查看运行状态',
      '  temp                 查看室内外温度',
      '  clear                清空控制台'
    ];
  }

  function statusLines() {
    const { watts, loadPct } = calcPower();
    const mode = MODES[state.mode] || MODES.cool;
    const w = weatherPayload;
    const source = weatherSource === 'live' ? 'LIVE' : weatherSource === 'cache' ? 'CACHE' : 'SIM';
    return [
      `[STATUS] ${state.power ? 'ON' : 'OFF'} · ${state.absolute ? 'ABSOLUTE' : mode.short} · 目标 ${state.temp}°C · 风速 ${FAN_LABELS[state.fan]} · 摆风${state.swing ? '开' : '关'} · 节能${state.eco ? '开' : '关'}`,
      `[STATUS] 室内 ${fmtOne(state.indoor ?? ambientTemp())}°C · 功率 ${watts}W (${state.power ? loadPct : 0}%) · 本次 ${state.energyKwh.toFixed(3)} 度 / ${formatCost(state.energyKwh * pricePerKwh)}`,
      `[STATUS] 室外 ${fmtOne(w.temp)}°C ${w.desc} [${source}] · 舒适度 ${comfortLabel()}`
    ];
  }

  function weatherLine() {
    const w = weatherPayload;
    const source = weatherSource === 'live' ? '实时' : weatherSource === 'cache' ? '缓存' : '离线模拟';
    return `[WEATHER] ${LOCATION.city} · ${fmtOne(w.temp)}°C ${w.desc} · 体感 ${fmtOne(w.feels)}°C · 湿度 ${w.humidity}% · 风 ${fmtOne(w.wind)}km/h · ${source}`;
  }

  function parseOnOff(token, fallbackValue = true) {
    if (token === undefined || token === '') return fallbackValue;
    const t = String(token).toLowerCase();
    if (['on', '1', 'true', '开', '开启'].includes(t)) return true;
    if (['off', '0', 'false', '关', '关闭'].includes(t)) return false;
    return null;
  }

  function runCommand(raw) {
    const rawCommand = String(raw || '').trim();
    if (!rawCommand) return;
    const lower = rawCommand.toLowerCase();
    const tokens = lower.split(/\s+/);
    logLine(`base@cooling:~$ ${rawCommand}`, 'command');
    history = history.filter((item) => item !== rawCommand);
    history.push(rawCommand);
    if (history.length > 40) history = history.slice(-40);
    historyIndex = history.length;

    const output = [];

    const handleAc = (parts) => {
      const sub = parts[1];
      if (!sub) {
        output.push('[ERR] 用法：ac on [16-30] / ac off / ac mode cool / ac fan 2 / ac eco on / ac absolute');
        return;
      }
      if (sub === 'on') {
        const next = parts[2] !== undefined ? Number(parts[2]) : NaN;
        if (Number.isFinite(next)) {
          if (next < MIN_TEMP || next > MAX_TEMP) {
            output.push(`[WARN] 温度范围 ${MIN_TEMP} - ${MAX_TEMP}°C`);
            return;
          }
          state.temp = Math.round(next);
          state.absolute = false;
        }
        powerOn({ silent: true });
        commit();
        output.push(`[OK] 机组已启动 · ${MODES[state.mode].label} ${state.temp}°C · ${FAN_LABELS[state.fan]}风`);
        return;
      }
      if (sub === 'off') {
        powerOff({ silent: true });
        output.push('[OK] 机组已关闭，进入待机');
        return;
      }
      if (/^\d+$/.test(sub)) {
        const next = Number(sub);
        if (next < MIN_TEMP || next > MAX_TEMP) {
          output.push(`[WARN] 温度范围 ${MIN_TEMP} - ${MAX_TEMP}°C`);
          return;
        }
        state.temp = Math.round(next);
        state.absolute = false;
        commit();
        output.push(`[OK] 目标温度已设为 ${state.temp}°C${state.power ? '' : '（设备未开机）'}`);
        return;
      }
      if (sub === 'set' || sub === 'temp') {
        const next = Number(parts[2]);
        if (!Number.isFinite(next) || next < MIN_TEMP || next > MAX_TEMP) {
          output.push(`[WARN] 温度范围 ${MIN_TEMP} - ${MAX_TEMP}°C`);
          return;
        }
        state.temp = Math.round(next);
        state.absolute = false;
        commit();
        output.push(`[OK] 目标温度已设为 ${state.temp}°C`);
        return;
      }
      if (sub === 'mode') {
        const nextMode = MODE_ALIASES[parts[2]];
        if (!nextMode) {
          output.push('[ERR] 模式可选：cool / heat / dry / fan（或 制冷 / 制热 / 除湿 / 送风）');
          return;
        }
        state.mode = nextMode;
        state.absolute = false;
        commit();
        output.push(`[OK] 运行模式 → ${MODES[state.mode].label}`);
        return;
      }
      if (sub === 'fan') {
        const rawFan = parts[2];
        const fan = FAN_ALIASES[rawFan];
        if (!fan) {
          output.push('[ERR] 风速可选：1 静音 / 2 低速 / 3 中速 / 4 高速');
          return;
        }
        state.fan = fan;
        state.absolute = false;
        commit();
        output.push(`[OK] 风速 → ${FAN_LABELS[state.fan]}`);
        return;
      }
      if (sub === 'swing') {
        const value = parseOnOff(parts[2], true);
        if (value === null) {
          output.push('[ERR] 用法：ac swing on|off');
          return;
        }
        state.swing = value;
        commit();
        output.push(`[OK] 摆风已${value ? '开启' : '关闭'}`);
        return;
      }
      if (sub === 'eco') {
        const value = parseOnOff(parts[2], true);
        if (value === null) {
          output.push('[ERR] 用法：ac eco on|off');
          return;
        }
        state.eco = value;
        if (value && state.absolute) state.absolute = false;
        commit();
        output.push(value ? '[OK] 节能模式已开启 · 压缩机功率上限 68%' : '[OK] 节能模式已关闭');
        return;
      }
      if (sub === 'absolute' || sub === 'zero' || sub === 'overdrive') {
        const value = parseOnOff(parts[2], !state.absolute);
        if (value === null) {
          output.push('[ERR] 用法：ac absolute [on|off]');
          return;
        }
        if (value) {
          toggleAbsolute(true);
          output.push('[OK] ⚠ ABSOLUTE ZERO 协议已启动：制冷 16°C · 高速 · 结霜加深 · 能耗超频');
        } else {
          toggleAbsolute(false);
          output.push('[OK] 绝对零度协议已关闭');
        }
        return;
      }
      if (sub === 'status') {
        output.push(...statusLines());
        return;
      }
      if (sub === 'help' || sub === '?') {
        output.push(...helpLines());
        return;
      }
      output.push(`[ERR] ac 未知子指令：${sub}，输入 help 查看可用指令`);
    };

    const first = tokens[0];
    if (first === 'help' || first === '?') {
      output.push(...helpLines());
    } else if (first === 'clear') {
      refs.consoleLog.replaceChildren();
      return;
    } else if (first === 'weather') {
      if (tokens[1] === 'refresh' || tokens[1] === 'sync') {
        fetchWeather(true);
        output.push('[WEATHER] 正在刷新实时天气…');
      } else {
        output.push(weatherLine());
      }
    } else if (first === 'status') {
      output.push(...statusLines());
    } else if (first === 'temp' || first === 'indoor') {
      output.push(`[TEMP] 室内 ${fmtOne(state.indoor ?? ambientTemp())}°C · 目标 ${state.temp}°C · 室外 ${fmtOne(weatherPayload.temp)}°C`);
    } else if (first === 'ac') {
      handleAc(tokens);
    } else if (first === 'on' || first === 'off') {
      handleAc(['ac', ...tokens]);
    } else if (['mode', 'fan', 'swing', 'eco', 'absolute', 'zero', 'set'].includes(first)) {
      handleAc(['ac', ...tokens]);
    } else if (/^\d+$/.test(first)) {
      handleAc(['ac', first]);
    } else {
      output.push(`[ERR] 未知指令：${rawCommand}。输入 help 查看可用指令。`);
    }

    output.forEach((line) => logLine(line, line.startsWith('[OK]') || line.startsWith('[WEATHER]') ? 'ok' : line.startsWith('[WARN]') ? 'warn' : line.startsWith('[ERR]') ? 'error' : ''));
  }

  /* ---------------- Airflow particles ---------------- */

  const canvas = refs.airflow;
  const ctx = canvas.getContext('2d');
  const particles = [];
  let airRaf = 0;
  let lastAirTs = 0;
  let canvasW = 0;
  let canvasH = 0;
  let ventBox = { x: 0, y: 0, w: 100 };
  let stageVisible = true;
  let resizeObserver = null;
  let intersectionObserver = null;

  function resizeCanvas() {
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    canvasW = Math.max(0, rect.width);
    canvasH = Math.max(0, rect.height);
    if (canvasW < 1 || canvasH < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(canvasW * dpr);
    const ph = Math.round(canvasH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function measureVent() {
    const canvasRect = canvas.getBoundingClientRect();
    const ventRect = refs.vent.getBoundingClientRect();
    if (ventRect.width < 1) return;
    ventBox = {
      x: ventRect.left - canvasRect.left,
      y: ventRect.bottom - canvasRect.top,
      w: ventRect.width
    };
  }

  function spawnParticle() {
    const spread = ventBox.w * 0.82;
    const startX = ventBox.x + ventBox.w * 0.09 + Math.random() * spread;
    const power = state.absolute ? 1.4 : 1;
    particles.push({
      x: startX,
      y: ventBox.y + Math.random() * 3,
      vx: (Math.random() - 0.5) * 14,
      vy: (26 + state.fan * 21 + Math.random() * 26) * power,
      life: 0,
      maxLife: 1.5 + Math.random() * 1.5,
      size: (1.3 + Math.random() * 2.1) * (state.fan >= 4 ? 1.12 : 1),
      phase: Math.random() * Math.PI * 2,
      swayAmp: 6 + Math.random() * 16,
      swaySpeed: 1.2 + Math.random() * 1.6,
      baseAlpha: 0.36 + Math.random() * 0.42
    });
  }

  function targetParticleCount() {
    if (!state.power) return 0;
    const base = [0, 12, 24, 38, 56][state.fan] || 24;
    return Math.round(base * (state.absolute ? 1.4 : 1) * (state.eco ? 0.8 : 1));
  }

  function airColor() {
    if (state.mode === 'heat') return '255, 176, 108';
    if (state.mode === 'dry') return '88, 224, 184';
    if (state.mode === 'fan') return '160, 198, 228';
    return '172, 244, 255';
  }

  function stepAir(ts) {
    airRaf = 0;
    if (disposed || !ctx || document.hidden || !stageVisible || reduceMotion.matches) return;
    const dt = Math.min(0.05, lastAirTs ? (ts - lastAirTs) / 1000 : 0.016);
    lastAirTs = ts;

    if (canvasW > 0 && canvasH > 0) {
      const targetCount = targetParticleCount();
      const spawnChance = Math.min(1, dt * (state.fan >= 4 ? 28 : 18));
      if (particles.length < targetCount && Math.random() < spawnChance) {
        spawnParticle();
        if (particles.length < targetCount && Math.random() < 0.45) spawnParticle();
      }

      ctx.clearRect(0, 0, canvasW, canvasH);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rgb = airColor();
      const swingAmplitude = state.swing ? 1 : 0.25;

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        if (p.y > canvasH + 20) {
          particles.splice(i, 1);
          continue;
        }
        const progress = p.life / p.maxLife;
        const alpha = Math.sin(Math.PI * progress) * p.baseAlpha;
        if (alpha <= 0.01) continue;
        const x = p.x + Math.sin(p.phase + p.life * p.swaySpeed) * p.swayAmp * swingAmplitude;
        const radius = p.size * (0.65 + progress * 0.7);
        ctx.beginPath();
        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.arc(x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
        // faint motion streak
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.45).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.7, radius * 0.6);
        ctx.moveTo(x, p.y);
        ctx.lineTo(x - p.vx * 0.08, p.y - p.vy * 0.045);
        ctx.stroke();
      }
      ctx.restore();
    }

    if ((state.power || particles.length > 0) && stageVisible && !document.hidden) {
      airRaf = window.requestAnimationFrame(stepAir);
    } else if (particles.length === 0 && ctx) {
      ctx.clearRect(0, 0, canvasW, canvasH);
    }
  }

  function ensureAirLoop() {
    if (disposed || airRaf || reduceMotion.matches || document.hidden || !stageVisible) return;
    if (!state.power && particles.length === 0) return;
    lastAirTs = 0;
    airRaf = window.requestAnimationFrame(stepAir);
  }

  /* ---------------- Tick loop ---------------- */

  function tick() {
    if (disposed) return;
    const beforeIndoor = state.indoor ?? ambientTemp();
    if (state.indoor === null) state.indoor = beforeIndoor;

    if (state.power) {
      const { watts } = calcPower();
      state.energyKwh += (watts / 1000) / 3600;

      if (state.mode === 'fan') {
        state.indoor += (ambientTemp() - state.indoor) * 0.02;
      } else {
        const rate = (state.absolute ? 0.3 : 0.17) * (0.72 + state.fan * 0.09) * (state.eco ? 0.86 : 1);
        const delta = state.temp - state.indoor;
        state.indoor += delta * rate;
        if (Math.abs(state.temp - state.indoor) < 0.05) state.indoor = state.temp;
      }
    } else {
      state.indoor += (ambientTemp() - state.indoor) * 0.015;
    }

    state.indoor = clamp(state.indoor, 6, 40);
    updateDynamic();
  }

  /* ---------------- Events ---------------- */

  function bindEvents() {
    refs.power.addEventListener('click', togglePower, { signal });
    refs.sound.addEventListener('click', toggleSound, { signal });
    refs.tempDown.addEventListener('click', () => stepTemp(-1), { signal });
    refs.tempUp.addEventListener('click', () => stepTemp(1), { signal });
    refs.ecoPreset.addEventListener('click', applyEcoPreset, { signal });
    refs.followOutdoor.addEventListener('click', applyFollowOutdoor, { signal });

    refs.modeButtons.forEach((button) => {
      button.addEventListener('click', () => setMode(button.dataset.mode), { signal });
    });
    refs.fanButtons.forEach((button) => {
      button.addEventListener('click', () => setFan(Number(button.dataset.fan)), { signal });
    });
    refs.swing.addEventListener('click', () => setSwing(), { signal });
    refs.eco.addEventListener('click', () => setEco(), { signal });

    refs.weatherRefresh.addEventListener('click', () => {
      if (weatherLoading) return;
      audio.click(660);
      window.clearTimeout(weatherSpinTimer);
      weatherSpinTimer = window.setTimeout(() => refs.weatherRefresh.classList.remove('is-spinning'), 900);
      fetchWeather(true);
    }, { signal });

    // Dial drag + keyboard
    let drag = null;
    refs.dial.addEventListener('pointerdown', (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      refs.dial.focus({ preventScroll: true });
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, startTemp: state.temp };
      try { refs.dial.setPointerCapture(event.pointerId); } catch {}
      refs.dial.classList.add('is-dragging');
      audio.click(640);
    }, { signal });

    const onPointerMove = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dy = drag.startY - event.clientY;
      const dx = event.clientX - drag.startX;
      const delta = Math.round((dy + dx * 0.45) / 12);
      const next = clamp(drag.startTemp + delta, MIN_TEMP, MAX_TEMP);
      if (next !== state.temp) {
        state.temp = next;
        if (state.absolute) state.absolute = false;
        commit();
      }
    };
    const endDrag = (event) => {
      if (!drag) return;
      if (event && event.pointerId !== undefined && event.pointerId !== drag.id) return;
      drag = null;
      refs.dial.classList.remove('is-dragging');
    };
    window.addEventListener('pointermove', onPointerMove, { signal });
    window.addEventListener('pointerup', endDrag, { signal });
    window.addEventListener('pointercancel', endDrag, { signal });

    refs.dial.addEventListener('keydown', (event) => {
      const key = event.key;
      if (key === 'ArrowUp' || key === 'ArrowRight') {
        event.preventDefault();
        stepTemp(1);
      } else if (key === 'ArrowDown' || key === 'ArrowLeft') {
        event.preventDefault();
        stepTemp(-1);
      } else if (key === 'Home') {
        event.preventDefault();
        setTemp(MIN_TEMP);
      } else if (key === 'End') {
        event.preventDefault();
        setTemp(MAX_TEMP);
      }
    }, { signal });

    // Console
    refs.consoleForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = refs.consoleInput.value;
      refs.consoleInput.value = '';
      runCommand(value);
      refs.consoleInput.focus();
    }, { signal });

    refs.chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        runCommand(chip.dataset.cmd || '');
        refs.consoleInput.focus({ preventScroll: true });
      }, { signal });
    });

    refs.consoleInput.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowUp') {
        if (!history.length) return;
        event.preventDefault();
        historyIndex = Math.max(0, historyIndex - 1);
        refs.consoleInput.value = history[historyIndex] ?? '';
      } else if (event.key === 'ArrowDown') {
        if (!history.length) return;
        event.preventDefault();
        historyIndex = Math.min(history.length, historyIndex + 1);
        refs.consoleInput.value = history[historyIndex] ?? '';
      }
    }, { signal });

    // Resize / visibility / intersection
    const onResize = () => {
      resizeCanvas();
      measureVent();
      ensureAirLoop();
    };
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(refs.stage);
    } else {
      window.addEventListener('resize', onResize, { signal });
    }

    if ('IntersectionObserver' in window) {
      intersectionObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        stageVisible = Boolean(entry && entry.isIntersecting);
        if (!stageVisible && airRaf) {
          window.cancelAnimationFrame(airRaf);
          airRaf = 0;
        } else if (stageVisible) {
          ensureAirLoop();
        }
      }, { threshold: 0.01 });
      intersectionObserver.observe(refs.stage);
    }

    document.addEventListener('visibilitychange', () => {
      const hidden = document.hidden;
      audio.setHidden(hidden);
      if (hidden) {
        if (airRaf) {
          window.cancelAnimationFrame(airRaf);
          airRaf = 0;
        }
      } else {
        ensureAirLoop();
      }
    }, { signal });

    reduceMotion.addEventListener?.('change', () => {
      if (reduceMotion.matches && airRaf) {
        window.cancelAnimationFrame(airRaf);
        airRaf = 0;
        if (ctx) ctx.clearRect(0, 0, canvasW, canvasH);
      } else {
        ensureAirLoop();
      }
    }, { signal });
  }

  /* ---------------- Boot ---------------- */

  function init() {
    bindEvents();
    render();

    if (state.indoor === null) {
      const cached = readWeatherCache();
      if (cached) {
        applyWeather(cached.data, 'cache', cached.fetchedAt);
      } else {
        applyWeather(buildSimulatedWeather(), 'fallback', 0);
      }
    }

    renderWeather();
    render();
    updateDynamic();

    logLine('LOOSECK CLIMATE CORE // LC-01 · SYSTEM READY', 'ok');
    logLine('输入 help 查看控制台指令，或直接点击电源启动机组。', 'info');

    initWeather();

    window.requestAnimationFrame(() => {
      if (disposed) return;
      resizeCanvas();
      measureVent();
      ensureAirLoop();
    });

    tickTimer = window.setInterval(tick, 1000);
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    window.clearInterval(tickTimer);
    window.clearTimeout(bootTimer);
    window.clearTimeout(weatherSpinTimer);
    if (weatherAbort) {
      weatherAbort.abort();
      weatherAbort = null;
    }
    if (airRaf) {
      window.cancelAnimationFrame(airRaf);
      airRaf = 0;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (intersectionObserver) {
      intersectionObserver.disconnect();
      intersectionObserver = null;
    }
    audio.destroy();
    particles.length = 0;
    controller.abort();
  }

  init();
  return cleanup;
}