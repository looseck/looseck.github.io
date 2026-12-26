import { readJSON, writeJSON } from '../../shared/storage.js';

export const id = 'electricity';
export const title = '电费管家';
export const status = 'available';

const LIVE_CACHE_KEY = 'mod-electricity-live-cache-v2';
const LIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const PRICE_KEY = 'mod-electricity-price-v1';
const DEFAULT_PRICE = 0.538;
const MIN_PRICE = 0.01;
const MAX_PRICE = 20;
const MAX_RECORDS = 2000;
const MAX_USAGE_GAP_MINUTES = 6 * 60;
const LOW_BALANCE_THRESHOLD = 20;
const RECHARGE_THRESHOLD = 1;
const MAX_RECHARGES_SHOWN = 6;
const AVERAGE_WINDOW_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BALANCE = 1e12;
const LIVE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
const CHINA_TIME_ZONE = 'Asia/Shanghai';
const moneyFormatter = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const datePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CHINA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

// Module-level cache survives route changes in the same document. A cached
// render is immediate; data is revalidated only after the short TTL.
let liveMemoryCache = null;

const TEMPLATE = `
  <section class="mod-electricity-root" aria-label="电费管家">
    <section class="mod-electricity-live" id="mod-electricity-live" aria-labelledby="mod-electricity-live-title">
      <div class="mod-electricity-live-head">
        <div>
          <p class="mod-electricity-kicker">AUTO_READER // 自动采集</p>
          <h3 class="mod-electricity-live-title" id="mod-electricity-live-title">今日用电</h3>
        </div>
        <div class="mod-electricity-head-actions">
          <label class="mod-electricity-price" for="mod-electricity-price">
            <span>电价</span>
            <input class="mod-electricity-price-input" id="mod-electricity-price" type="number" inputmode="decimal" min="0.01" max="20" step="0.001" aria-label="电价（元/度）">
            <span>元/度</span>
          </label>
          <button class="mod-electricity-refresh" id="mod-electricity-refresh" type="button" aria-label="立即同步最新电费数据">
            <svg class="mod-electricity-refresh-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4.8 9.8A7.5 7.5 0 1 1 5 15.4M4.8 4.8v5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span id="mod-electricity-refresh-label">同步</span>
          </button>
        </div>
      </div>

      <div class="mod-electricity-update">
        <span class="mod-electricity-live-state" id="mod-electricity-live-state" data-state="loading">同步中</span>
        <span class="mod-electricity-live-updated" id="mod-electricity-live-updated" aria-live="polite"><span class="mod-electricity-updated-full">正在同步自动余额…</span><span class="mod-electricity-updated-short">同步中</span></span>
      </div>

      <div class="mod-electricity-metrics">
        <article class="mod-electricity-metric mod-electricity-metric--today">
          <span class="mod-electricity-metric-label">今日已用</span>
          <strong class="mod-electricity-metric-value" id="mod-electricity-today">—</strong>
          <span class="mod-electricity-convert" id="mod-electricity-today-kwh">≈ — 度</span>
          <span class="mod-electricity-compare" id="mod-electricity-compare" data-trend="none">数据积累中</span>
        </article>

        <article class="mod-electricity-metric mod-electricity-metric--yesterday">
          <span class="mod-electricity-metric-label">昨日同期</span>
          <strong class="mod-electricity-metric-value" id="mod-electricity-yesterday-same">—</strong>
          <span class="mod-electricity-metric-note" id="mod-electricity-yesterday-total">昨日全天 —</span>
        </article>

        <article class="mod-electricity-metric mod-electricity-metric--balance">
          <span class="mod-electricity-metric-label">当前余额</span>
          <strong class="mod-electricity-metric-value mod-electricity-metric-value--balance" id="mod-electricity-balance">—</strong>
          <span class="mod-electricity-convert" id="mod-electricity-balance-kwh">≈ — 度</span>
          <span class="mod-electricity-low" id="mod-electricity-low" hidden>余额偏低 · 低于 ¥20</span>
        </article>
      </div>

      <div class="mod-electricity-secondary" aria-label="用电概览">
        <article class="mod-electricity-mini mod-electricity-mini--runway" id="mod-electricity-runway-card" data-tone="none">
          <span class="mod-electricity-mini-label">余额可用</span>
          <strong class="mod-electricity-mini-value" id="mod-electricity-runway">—</strong>
          <span class="mod-electricity-mini-note" id="mod-electricity-runway-note"><span class="mod-electricity-runway-note-full">按近 7 天日均估算</span><span class="mod-electricity-runway-note-short">按近 7 天日均估算</span></span>
        </article>

        <article class="mod-electricity-mini mod-electricity-mini--week">
          <span class="mod-electricity-mini-label"><span class="mod-electricity-label-full">本周已用</span><span class="mod-electricity-label-short">本周</span></span>
          <strong class="mod-electricity-mini-value" id="mod-electricity-week">—</strong>
          <span class="mod-electricity-mini-note" id="mod-electricity-week-compare" data-trend="none">上周同期 —</span>
        </article>

        <article class="mod-electricity-mini mod-electricity-mini--month">
          <span class="mod-electricity-mini-label"><span class="mod-electricity-label-full">本月累计</span><span class="mod-electricity-label-short">本月</span></span>
          <strong class="mod-electricity-mini-value" id="mod-electricity-month">—</strong>
          <span class="mod-electricity-mini-note" id="mod-electricity-month-compare" data-trend="none">上月同期 —</span>
        </article>

        <article class="mod-electricity-mini mod-electricity-mini--last-month-chip" id="mod-electricity-last-month-card">
          <span class="mod-electricity-mini-label">上月</span>
          <strong class="mod-electricity-mini-value" id="mod-electricity-last-month">—</strong>
        </article>

        <article class="mod-electricity-mini mod-electricity-mini--average">
          <span class="mod-electricity-mini-label"><span class="mod-electricity-label-full">日均用电</span><span class="mod-electricity-label-short">日均</span></span>
          <strong class="mod-electricity-mini-value" id="mod-electricity-average">—</strong>
          <span class="mod-electricity-mini-note" id="mod-electricity-average-note">近 7 天日均</span>
        </article>

        <article class="mod-electricity-mini mod-electricity-mini--yesterday-chip">
          <span class="mod-electricity-mini-label">昨日</span>
          <strong class="mod-electricity-mini-value" id="mod-electricity-yesterday-chip">—</strong>
        </article>
      </div>

      <figure class="mod-electricity-chart-panel">
        <div class="mod-electricity-chart-head">
          <div class="mod-electricity-chart-heading">
            <span class="mod-electricity-chart-title">两日累计用量</span>
            <span class="mod-electricity-chart-sub" id="mod-electricity-chart-sub">等待数据</span>
          </div>
          <div class="mod-electricity-legend" aria-label="图例">
            <span class="mod-electricity-legend-item">
              <span class="mod-electricity-legend-dot mod-electricity-legend-dot--today" aria-hidden="true"></span>
              今天 <b id="mod-electricity-legend-today">—</b>
            </span>
            <span class="mod-electricity-legend-item">
              <span class="mod-electricity-legend-dot mod-electricity-legend-dot--yesterday" aria-hidden="true"></span>
              昨天全天 <b id="mod-electricity-legend-yesterday">—</b>
            </span>
          </div>
        </div>

        <div class="mod-electricity-chart-wrap">
          <svg class="mod-electricity-chart" id="mod-electricity-chart" viewBox="0 0 760 220" preserveAspectRatio="none" role="img" aria-label="两日累计用电量对比图"></svg>
          <p class="mod-electricity-chart-empty" id="mod-electricity-chart-empty">数据生成中，请稍候...</p>
        </div>

        <figcaption class="mod-electricity-chart-axis" aria-hidden="true">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </figcaption>
      </figure>

      <section class="mod-electricity-recharges" aria-labelledby="mod-electricity-recharges-title">
        <button class="mod-electricity-recharge-toggle" id="mod-electricity-recharge-toggle" type="button" aria-expanded="false" aria-controls="mod-electricity-recharge-body">
          <span class="mod-electricity-recharge-toggle-icon" aria-hidden="true">+</span>
          <span class="mod-electricity-recharge-toggle-main">
            <span class="mod-electricity-recharge-toggle-top">
              充值记录 <span class="mod-electricity-recharge-count" id="mod-electricity-recharge-count">0 笔</span>
            </span>
            <span class="mod-electricity-recharge-toggle-sub" id="mod-electricity-recharge-summary">暂无充值记录 · 自上次充值已用 —</span>
          </span>
          <span class="mod-electricity-recharge-chevron" aria-hidden="true">›</span>
        </button>
        <div class="mod-electricity-recharge-body" id="mod-electricity-recharge-body">
          <div class="mod-electricity-recharges-head">
            <div>
              <p class="mod-electricity-kicker">RECHARGE // 自动识别</p>
              <h3 class="mod-electricity-recharges-title" id="mod-electricity-recharges-title">充值记录</h3>
            </div>
            <span class="mod-electricity-since" id="mod-electricity-since">自上次充值已用 —</span>
          </div>
          <ul class="mod-electricity-recharge-list" id="mod-electricity-recharge-list"></ul>
          <p class="mod-electricity-recharge-empty" id="mod-electricity-recharge-empty" hidden>暂无充值记录</p>
          <p class="mod-electricity-recharge-note">相邻两次采集之间余额净增 ≥ ¥1 会被识别为充值，金额为区间净增估算；页面只读取同源 data.json，电价仅保存在本机浏览器。</p>
        </div>
      </section>

      <p class="mod-electricity-live-note">按相邻两次采集的余额差估算，用量从已有采集区间开始累计；充值等余额上升不计入用量，超过 6 小时的空档也不计入。页面只读取同源 data.json，不直接访问外部缴费网站。</p>
    </section>
  </section>
`;

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const refs = {
    liveSection: $('#mod-electricity-live'),
    todayCard: $('.mod-electricity-metric--today'),
    liveState: $('#mod-electricity-live-state'),
    liveUpdated: $('#mod-electricity-live-updated'),
    liveUpdatedFull: $('#mod-electricity-live-updated .mod-electricity-updated-full'),
    liveUpdatedShort: $('#mod-electricity-live-updated .mod-electricity-updated-short'),
    liveHead: $('.mod-electricity-live-head'),
    headActions: $('.mod-electricity-head-actions'),
    liveUpdateBlock: $('.mod-electricity-update'),
    liveRefresh: $('#mod-electricity-refresh'),
    liveRefreshLabel: $('#mod-electricity-refresh-label'),
    today: $('#mod-electricity-today'),
    todayKwh: $('#mod-electricity-today-kwh'),
    compare: $('#mod-electricity-compare'),
    yesterdaySame: $('#mod-electricity-yesterday-same'),
    yesterdayTotal: $('#mod-electricity-yesterday-total'),
    balance: $('#mod-electricity-balance'),
    balanceKwh: $('#mod-electricity-balance-kwh'),
    low: $('#mod-electricity-low'),
    price: $('#mod-electricity-price'),
    runwayCard: $('#mod-electricity-runway-card'),
    runway: $('#mod-electricity-runway'),
    runwayNote: $('#mod-electricity-runway-note'),
    runwayNoteFull: $('#mod-electricity-runway-note .mod-electricity-runway-note-full'),
    runwayNoteShort: $('#mod-electricity-runway-note .mod-electricity-runway-note-short'),
    week: $('#mod-electricity-week'),
    weekCompare: $('#mod-electricity-week-compare'),
    month: $('#mod-electricity-month'),
    monthCompare: $('#mod-electricity-month-compare'),
    lastMonthChip: $('#mod-electricity-last-month-card'),
    lastMonth: $('#mod-electricity-last-month'),
    average: $('#mod-electricity-average'),
    averageNote: $('#mod-electricity-average-note'),
    yesterdayChip: $('#mod-electricity-yesterday-chip'),
    since: $('#mod-electricity-since'),
    rechargeSection: $('#mod-electricity-live .mod-electricity-recharges'),
    rechargeToggle: $('#mod-electricity-recharge-toggle'),
    rechargeCount: $('#mod-electricity-recharge-count'),
    rechargeSummary: $('#mod-electricity-recharge-summary'),
    rechargeList: $('#mod-electricity-recharge-list'),
    rechargeEmpty: $('#mod-electricity-recharge-empty'),
    chart: $('#mod-electricity-chart'),
    chartSub: $('#mod-electricity-chart-sub'),
    chartEmpty: $('#mod-electricity-chart-empty'),
    legendToday: $('#mod-electricity-legend-today'),
    legendYesterday: $('#mod-electricity-legend-yesterday')
  };

  // These layout hooks live on router-owned shells. The router removes them
  // with the DOM after the leave transition instead of tearing layout early.
  const pageShell = container.closest('.detail-shell');
  const pageView = container.closest('.view--detail');
  pageShell?.classList.add('mod-electricity-page');
  pageView?.classList.add('mod-electricity-page-view');

  const controller = new AbortController();
  const { signal } = controller;
  let disposed = false;
  let liveLoading = false;
  let liveAbortController = null;
  let liveRequestId = 0;
  let pricePerKwh = readPrice();
  let lastRendered = null;
  let renderedRechargeKeys = null;
  let syncPulseTimer = 0;
  const numberAnimations = new Map();
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobileLayout = window.matchMedia('(max-width: 600px)');

  init();

  function init() {
    syncMobileControls();
    mobileLayout.addEventListener('change', syncMobileControls, { signal });
    refs.price.value = formatPriceInput(pricePerKwh);
    refs.price.addEventListener('change', handlePriceChange, { signal });
    refs.price.addEventListener('blur', () => {
      refs.price.value = formatPriceInput(pricePerKwh);
    }, { signal });
    refs.liveRefresh.addEventListener(
      'click',
      () => loadLiveBalance({ force: true }),
      { signal }
    );
    refs.rechargeToggle.addEventListener('click', () => {
      const isOpen = refs.rechargeToggle.getAttribute('aria-expanded') === 'true';
      refs.rechargeToggle.setAttribute('aria-expanded', String(!isOpen));
      refs.rechargeSection.classList.toggle('is-open', !isOpen);
    }, { signal });
    loadLiveBalance();
  }

  function syncMobileControls() {
    if (mobileLayout.matches) {
      if (refs.headActions.parentElement !== refs.todayCard) {
        refs.todayCard.append(refs.liveUpdateBlock, refs.headActions);
      }
      return;
    }
    if (refs.headActions.parentElement !== refs.liveHead) {
      refs.liveHead.appendChild(refs.headActions);
      refs.liveHead.insertAdjacentElement('afterend', refs.liveUpdateBlock);
    }
  }

  function setLiveUpdated(fullText, shortText = fullText) {
    refs.liveUpdatedFull.textContent = fullText;
    refs.liveUpdatedShort.textContent = shortText;
  }

  function shortLiveTime(time) {
    return time.slice(5);
  }

  function setRunwayNote(fullText, shortText = fullText) {
    refs.runwayNoteFull.textContent = fullText;
    refs.runwayNoteShort.textContent = shortText;
  }

  function readPrice() {
    const stored = Number(readJSON(PRICE_KEY, DEFAULT_PRICE));
    if (!Number.isFinite(stored) || stored < MIN_PRICE || stored > MAX_PRICE) {
      return DEFAULT_PRICE;
    }
    return stored;
  }

  function handlePriceChange() {
    const next = Number(refs.price.value);
    if (!Number.isFinite(next) || next < MIN_PRICE || next > MAX_PRICE) {
      refs.price.value = formatPriceInput(pricePerKwh);
      return;
    }
    pricePerKwh = Math.round(next * 1000) / 1000;
    writeJSON(PRICE_KEY, pricePerKwh);
    refs.price.value = formatPriceInput(pricePerKwh);
    if (lastRendered) {
      renderLiveData(lastRendered.records, lastRendered.mode, { preserveStatus: true });
    }
  }

  function readLiveCache() {
    if (liveMemoryCache) return liveMemoryCache;

    const stored = readJSON(LIVE_CACHE_KEY, null);
    if (!stored || typeof stored !== 'object') return null;

    const liveRecords = normalizeLiveRecords(stored.records);
    if (!liveRecords.length) return null;

    const fetchedAt = Number(stored.fetchedAt);
    liveMemoryCache = {
      records: liveRecords,
      fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : 0
    };
    return liveMemoryCache;
  }

  function normalizeLiveRecords(rawRecords) {
    if (!Array.isArray(rawRecords)) return [];

    const recordsByTime = new Map();
    rawRecords.forEach((source) => {
      if (!source || typeof source !== 'object' || Array.isArray(source)) return;

      const time = typeof source.time === 'string' ? source.time.trim() : '';
      if (!LIVE_TIME_PATTERN.test(time)) return;

      const balance = typeof source.balance === 'number' ? source.balance : Number(source.balance);
      if (!Number.isFinite(balance) || Math.abs(balance) > MAX_BALANCE) return;

      recordsByTime.set(time, {
        time,
        balance: roundMoney(balance)
      });
    });

    return Array.from(recordsByTime.values())
      .sort((first, second) => first.time.localeCompare(second.time))
      .slice(-MAX_RECORDS);
  }

  function rememberLiveData(liveRecords) {
    const cached = {
      records: liveRecords.slice(-MAX_RECORDS),
      fetchedAt: Date.now()
    };
    liveMemoryCache = cached;
    writeJSON(LIVE_CACHE_KEY, cached);
  }

  async function loadLiveBalance(options = {}) {
    const { force = false } = options;
    if (disposed || liveLoading) return;

    const cached = readLiveCache();
    if (cached) {
      renderLiveData(cached.records, 'cached');
      if (!force && Date.now() - cached.fetchedAt < LIVE_CACHE_TTL_MS) {
        setLiveState('cached', '已缓存');
        return;
      }
    }

    liveLoading = true;
    setLiveBusy(true);
    setLiveState('loading', '同步中');

    if (cached) {
      const latest = cached.records[cached.records.length - 1];
      setLiveUpdated(`最后更新 ${latest.time} · 正在检查更新`, '正在检查更新');
    } else {
      showLoadingState();
    }

    const requestId = ++liveRequestId;
    if (liveAbortController) liveAbortController.abort();
    const requestController = new AbortController();
    liveAbortController = requestController;

    try {
      const response = await fetch(new URL('data.json', document.baseURI), {
        cache: 'no-cache',
        headers: { Accept: 'application/json' },
        signal: requestController.signal
      });

      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        throw error;
      }

      const payload = await response.json();
      const liveRecords = normalizeLiveRecords(payload);
      if (!liveRecords.length) {
        const error = new Error('No usable live records');
        error.code = 'empty';
        throw error;
      }

      if (disposed || requestId !== liveRequestId) return;

      rememberLiveData(liveRecords);
      renderLiveData(liveRecords, 'live');
    } catch (error) {
      if (error.name === 'AbortError' || disposed || requestId !== liveRequestId) return;

      if (cached) {
        const latest = cached.records[cached.records.length - 1];
        renderLiveData(cached.records, 'cached');
        setLiveState('error', '同步失败');
        setLiveUpdated(`同步失败 · 缓存至 ${latest.time}`, `缓存至 ${shortLiveTime(latest.time)}`);
      } else {
        const missing = error.status === 404 || error.code === 'empty';
        showEmptyState(
          missing ? '数据生成中，请稍候...' : '自动余额暂不可用，请稍后重试',
          missing ? 'waiting' : 'error',
          missing ? '等待数据' : '同步失败',
          missing ? '数据生成中，请稍候...' : '暂时无法加载用量数据'
        );
      }
    } finally {
      if (requestId === liveRequestId) {
        liveLoading = false;
        liveAbortController = null;
        setLiveBusy(false);
      }
    }
  }

  function renderLiveData(liveRecords, mode, options = {}) {
    lastRendered = { records: liveRecords, mode };
    const latest = liveRecords[liveRecords.length - 1];
    const analysis = analyzeUsage(liveRecords);
    const isLow = latest.balance < LOW_BALANCE_THRESHOLD;
    const compare = buildComparison(analysis.todayUsed, analysis.yesterdaySame);

    refs.liveSection.classList.toggle('mod-electricity-live--low', isLow);
    if (!options.preserveStatus) {
      setLiveUpdated(`最后更新 ${latest.time}`, shortLiveTime(latest.time));
    }
    setAnimatedNumber(refs.balance, latest.balance, formatMoney);
    refs.balanceKwh.textContent = `≈ ${formatKwh(latest.balance / pricePerKwh)} 度`;
    refs.low.hidden = !isLow;

    setAnimatedNumber(refs.today, analysis.todayUsed, formatMoney);
    refs.todayKwh.textContent =
      analysis.todayUsed === null
        ? '≈ — 度'
        : `≈ ${formatKwh(analysis.todayUsed / pricePerKwh)} 度`;
    refs.compare.textContent = compare.text;
    refs.compare.dataset.trend = compare.trend;
    setAnimatedNumber(refs.yesterdaySame, analysis.yesterdaySame, formatMoney);
    setAnimatedNumber(refs.yesterdayChip, analysis.yesterdayTotal, formatMoney);
    refs.yesterdayTotal.textContent =
      analysis.yesterdayTotal === null ? '昨日全天 —' : `昨日全天 ${formatMoney(analysis.yesterdayTotal)}`;
    refs.legendToday.textContent =
      analysis.todayUsed === null ? '—' : formatMoney(analysis.todayUsed);
    refs.legendYesterday.textContent =
      analysis.yesterdayTotal === null ? '—' : formatMoney(analysis.yesterdayTotal);
    refs.chartSub.textContent =
      analysis.cutoffMinute === null ? '今日暂无采集' : `截至 ${formatMinute(analysis.cutoffMinute)}`;

    renderSecondaryMetrics(analysis);
    renderRecharges(analysis, mode, !options.preserveStatus);
    renderUsageChart(analysis);
    if (!options.preserveStatus) {
      const isLiveSuccess = mode === 'live';
      setLiveState(mode === 'live' ? 'live' : 'cached', mode === 'live' ? '已同步' : '已缓存');
      if (isLiveSuccess) pulseSyncedCard();
    }
  }

  function renderSecondaryMetrics(analysis) {
    const { runway, week, month, lastMonth, dailyAverage, dailyAverageDays } = analysis;

    if (runway) {
      refs.runwayCard.dataset.tone = runway.tone;
      refs.runway.textContent = runway.daysLeft <= 0 ? '不足 1 天' : `约 ${runway.daysLeft} 天`;
      setRunwayNote(
        `预计 ${runway.expectedDateText}见底 · 近 ${dailyAverageDays} 天日均 ${formatMoney(dailyAverage)}`,
        `预计 ${runway.expectedDateText}见底`
      );
    } else {
      refs.runwayCard.dataset.tone = 'none';
      refs.runway.textContent = '—';
      setRunwayNote('需至少 1 天完整记录');
    }

    setAnimatedNumber(refs.week, week.used, formatMoney);
    refs.weekCompare.textContent = week.compare.text;
    refs.weekCompare.dataset.trend = week.compare.trend;

    setAnimatedNumber(refs.month, month.used, formatMoney);
    refs.monthCompare.textContent = month.compare.text;
    refs.monthCompare.dataset.trend = month.compare.trend;

    setAnimatedNumber(refs.lastMonth, lastMonth.used, formatMoney);
    if (lastMonth.used === null) {
      refs.lastMonthChip.removeAttribute('title');
    } else {
      refs.lastMonthChip.title = lastMonth.complete
        ? '上月累计用电'
        : '上月已采集部分（更早的采集记录暂缺）';
    }

    setAnimatedNumber(refs.average, dailyAverage, (value) => `${formatMoney(value)}/天`);
    refs.averageNote.textContent =
      dailyAverage === null
        ? '数据积累中'
        : `近 ${dailyAverageDays} 天日均 · ≈ ${formatKwh(dailyAverage / pricePerKwh)} 度/天`;
  }

  function renderRecharges(analysis, mode, animate) {
    const { recharges } = analysis;
    refs.since.textContent =
      analysis.sinceLastRecharge === null
        ? '暂无充值记录'
        : `自上次充值已用 ${formatMoney(analysis.sinceLastRecharge)}`;
    refs.rechargeCount.textContent = `${recharges.length} 笔`;
    if (recharges.length) {
      const latestRecharge = recharges[recharges.length - 1];
      const sinceText = analysis.sinceLastRecharge === null
        ? '上次充值后已用 —'
        : `上次充值后已用 ${formatMoney(analysis.sinceLastRecharge)}`;
      refs.rechargeSummary.textContent =
        `最近 ${latestRecharge.time.slice(5, 10)} +${formatMoney(latestRecharge.amount)} · ${sinceText}`;
    } else {
      refs.rechargeSummary.textContent = '暂无充值记录 · 自上次充值已用 —';
    }
    refs.rechargeList.replaceChildren();
    refs.rechargeEmpty.hidden = recharges.length > 0;

    const shown = recharges.slice(-MAX_RECHARGES_SHOWN).reverse();
    const keys = shown.map((item) => `${item.time}|${item.amount}|${item.balance}`);
    const isFirstPopulate = renderedRechargeKeys === null;
    const newKeys = new Set();
    if (!isFirstPopulate) {
      keys.forEach((key) => {
        if (!renderedRechargeKeys.has(key)) newKeys.add(key);
      });
    }
    const canAnimateRows = animate && !motionPreference.matches;

    shown.forEach((item, index) => {
      const key = keys[index];
      const row = document.createElement('li');
      row.className = 'mod-electricity-recharge-item';

      const isFirstRow = animate && isFirstPopulate;
      const isNewRow = animate && mode === 'live' && newKeys.has(key);
      if (canAnimateRows && (isFirstRow || isNewRow)) {
        row.classList.add('is-enter');
        if (isNewRow) {
          row.classList.add('is-new');
        } else {
          row.style.setProperty('--row-i', String(Math.min(index, MAX_RECHARGES_SHOWN - 1)));
        }
      }

      const time = document.createElement('span');
      time.className = 'mod-electricity-recharge-time';
      time.textContent = item.time;

      const amount = document.createElement('strong');
      amount.className = 'mod-electricity-recharge-amount';
      amount.textContent = `+${formatMoney(item.amount)}`;

      const balance = document.createElement('span');
      balance.className = 'mod-electricity-recharge-balance';
      balance.textContent = `充值后余额 ${formatMoney(item.balance)}`;

      row.append(time, amount, balance);
      refs.rechargeList.append(row);
    });

    renderedRechargeKeys = new Set(keys);

    if (recharges.length > shown.length) {
      const more = document.createElement('li');
      more.className = 'mod-electricity-recharge-more';
      more.textContent = `仅展示最近 ${MAX_RECHARGES_SHOWN} 条，共 ${recharges.length} 条`;
      refs.rechargeList.append(more);
    }
  }

  function resetExtendedMetrics(runwayNote) {
    refs.todayKwh.textContent = '≈ — 度';
    refs.balanceKwh.textContent = '≈ — 度';
    refs.runwayCard.dataset.tone = 'none';
    refs.runway.textContent = '—';
    setRunwayNote(runwayNote);
    refs.week.textContent = '—';
    refs.weekCompare.textContent = '上周同期 —';
    refs.weekCompare.dataset.trend = 'none';
    refs.month.textContent = '—';
    refs.monthCompare.textContent = '上月同期 —';
    refs.monthCompare.dataset.trend = 'none';
    refs.lastMonth.textContent = '—';
    refs.lastMonthChip.removeAttribute('title');
    refs.average.textContent = '—';
    refs.averageNote.textContent = '近 7 天日均';
    refs.yesterdayChip.textContent = '—';
    refs.since.textContent = '自上次充值已用 —';
    refs.rechargeCount.textContent = '0 笔';
    refs.rechargeSummary.textContent = '暂无充值记录 · 自上次充值已用 —';
    refs.rechargeList.replaceChildren();
    refs.rechargeEmpty.hidden = false;
    renderedRechargeKeys = null;
    resetAnimatedNumbers();
  }

  function showLoadingState() {
    setLiveUpdated('正在同步自动余额…', '正在同步…');
    refs.today.textContent = '—';
    refs.compare.textContent = '数据积累中';
    refs.compare.dataset.trend = 'none';
    refs.yesterdaySame.textContent = '—';
    refs.yesterdayTotal.textContent = '昨日全天 —';
    refs.balance.textContent = '—';
    refs.low.hidden = true;
    refs.legendToday.textContent = '—';
    refs.legendYesterday.textContent = '—';
    refs.chartSub.textContent = '正在获取数据';
    refs.chart.innerHTML = '';
    refs.chartEmpty.hidden = false;
    refs.chartEmpty.textContent = '正在同步…';
    refs.chart.setAttribute('aria-label', '两日累计用电量对比图，暂无数据');
    refs.liveSection.classList.remove('mod-electricity-live--low');
    resetExtendedMetrics('按近 7 天日均估算');
    setLiveState('loading', '同步中');
  }

  function showEmptyState(message, state, statusText, chartMessage) {
    setLiveUpdated(message, state === 'waiting' ? '等待采集' : '请稍后重试');
    refs.today.textContent = '—';
    refs.compare.textContent = '等待数据';
    refs.compare.dataset.trend = 'none';
    refs.yesterdaySame.textContent = '—';
    refs.yesterdayTotal.textContent = '昨日全天 —';
    refs.balance.textContent = '—';
    refs.low.hidden = true;
    refs.legendToday.textContent = '—';
    refs.legendYesterday.textContent = '—';
    refs.chartSub.textContent = '等待数据';
    refs.chart.innerHTML = '';
    refs.chartEmpty.hidden = false;
    refs.chartEmpty.textContent = chartMessage;
    refs.chart.setAttribute('aria-label', '两日累计用电量对比图，暂无数据');
    refs.liveSection.classList.remove('mod-electricity-live--low');
    resetExtendedMetrics('暂无数据');
    setLiveState(state, statusText);
  }

  function setLiveState(state, label) {
    refs.liveState.dataset.state = state;
    refs.liveState.textContent = label;
  }

  function setLiveBusy(isBusy) {
    refs.liveRefresh.disabled = isBusy;
    refs.liveRefresh.setAttribute('aria-busy', String(isBusy));
    refs.liveRefreshLabel.textContent = isBusy ? '同步中' : '同步';
  }

  function cancelNumberAnimation(el) {
    const frame = numberAnimations.get(el);
    if (frame) cancelAnimationFrame(frame);
    numberAnimations.delete(el);
    el.classList.remove('is-counting');
  }

  function resetAnimatedNumbers() {
    numberAnimations.forEach((frame) => cancelAnimationFrame(frame));
    numberAnimations.clear();
    container.querySelectorAll('.is-counting').forEach((el) => el.classList.remove('is-counting'));
    [refs.today, refs.yesterdaySame, refs.yesterdayChip, refs.balance, refs.week, refs.month, refs.lastMonth, refs.average].forEach((el) => {
      delete el.dataset.numberValue;
    });
  }

  function setAnimatedNumber(el, value, format) {
    cancelNumberAnimation(el);
    if (value === null || !Number.isFinite(value)) {
      delete el.dataset.numberValue;
      el.textContent = '—';
      return;
    }

    const rawPrevious = el.dataset.numberValue;
    const previous = rawPrevious === undefined ? null : Number(rawPrevious);
    el.dataset.numberValue = String(value);
    const finalText = format(value);
    if (
      motionPreference.matches
      || (previous !== null && Math.abs(previous - value) < 0.0005)
    ) {
      el.textContent = finalText;
      return;
    }

    const from = previous === null ? 0 : previous;
    const duration = 560;
    const startTime = performance.now();
    el.classList.add('is-counting');

    const step = (now) => {
      const progress = Math.min(1, Math.max(0, (now - startTime) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = format(from + (value - from) * eased);
      if (progress < 1) {
        numberAnimations.set(el, requestAnimationFrame(step));
        return;
      }
      numberAnimations.delete(el);
      el.classList.remove('is-counting');
      el.textContent = finalText;
    };
    numberAnimations.set(el, requestAnimationFrame(step));
  }

  function pulseSyncedCard() {
    clearTimeout(syncPulseTimer);
    refs.liveSection.classList.remove('is-synced');
    void refs.liveSection.offsetWidth;
    refs.liveSection.classList.add('is-synced');
    syncPulseTimer = window.setTimeout(() => {
      refs.liveSection.classList.remove('is-synced');
      syncPulseTimer = 0;
    }, 780);
  }

  function analyzeUsage(liveRecords) {
    const todayKey = chinaDateKey();
    const yesterdayKey = chinaDateKey(new Date(Date.now() - DAY_MS));
    const makeDay = () => ({
      samples: [],
      used: 0,
      measured: false,
      latestMinute: null
    });
    const days = new Map([
      [todayKey, makeDay()],
      [yesterdayKey, makeDay()]
    ]);
    const allDays = new Map();
    const recharges = [];

    const parsed = liveRecords.map((record) => ({
      ...record,
      ...parseRecordTime(record.time)
    }));

    for (let index = 0; index < parsed.length; index += 1) {
      const current = parsed[index];
      const currentDay = days.get(current.date);
      if (currentDay) currentDay.latestMinute = current.minuteOfDay;

      if (index === 0) continue;

      const previous = parsed[index - 1];
      const delta = roundMoney(current.balance - previous.balance);
      if (delta >= RECHARGE_THRESHOLD) {
        recharges.push({
          index,
          time: current.time,
          date: current.date,
          amount: delta,
          balance: current.balance
        });
      }

      const gap = current.absoluteMinute - previous.absoluteMinute;
      if (gap <= 0 || gap > MAX_USAGE_GAP_MINUTES) continue;

      const spent = Math.max(0, roundMoney(previous.balance - current.balance));
      const dayStat = allDays.get(current.date) || { used: 0, measured: false, samples: [] };
      dayStat.used = roundMoney(dayStat.used + spent);
      dayStat.measured = true;
      dayStat.samples.push({ minute: current.minuteOfDay, value: dayStat.used });
      allDays.set(current.date, dayStat);

      if (currentDay) {
        currentDay.used = roundMoney(currentDay.used + spent);
        currentDay.measured = true;
        currentDay.samples.push({
          minute: current.minuteOfDay,
          value: currentDay.used
        });
      }
    }

    const today = days.get(todayKey);
    const yesterday = days.get(yesterdayKey);
    const cutoffMinute = today.latestMinute;
    const yesterdaySame =
      cutoffMinute === null ? null : valueAtMinute(yesterday.samples, cutoffMinute);
    const latest = liveRecords[liveRecords.length - 1];
    const earliestDateKey = parsed.length ? parsed[0].date : todayKey;

    const completeDates = Array.from(allDays.keys())
      .filter((dateKey) => dateKey < todayKey && allDays.get(dateKey).measured)
      .sort();
    const averageDates = completeDates.slice(-AVERAGE_WINDOW_DAYS);
    const dailyAverageDays = averageDates.length;
    const dailyAverage = dailyAverageDays
      ? roundMoney(
          averageDates.reduce((sum, dateKey) => sum + allDays.get(dateKey).used, 0) /
            dailyAverageDays
        )
      : null;

    let runway = null;
    if (dailyAverage !== null && dailyAverage > 0.005 && latest.balance >= 0) {
      const daysLeft = Math.floor(latest.balance / dailyAverage);
      runway = {
        daysLeft,
        expectedDateText: formatExpectedDate(todayKey, daysLeft),
        tone: daysLeft <= 3 ? 'danger' : daysLeft <= 7 ? 'warn' : 'ok'
      };
    }

    const dayOffset = (weekdayOfKey(todayKey) + 6) % 7;
    const weekStart = addDaysToKey(todayKey, -dayOffset);
    const thisWeek = sumUsageRange(allDays, weekStart, todayKey, cutoffMinute);
    const lastWeekStart = addDaysToKey(weekStart, -7);
    const lastWeekEnd = addDaysToKey(lastWeekStart, dayOffset);
    const lastWeek = sumUsageRange(allDays, lastWeekStart, lastWeekEnd, cutoffMinute);
    const weekCompare = buildPeriodComparison(
      thisWeek.total,
      lastWeek.total,
      '上周同期',
      earliestDateKey < lastWeekStart
    );

    const monthStart = `${todayKey.slice(0, 7)}-01`;
    const thisMonth = sumUsageRange(allDays, monthStart, todayKey, cutoffMinute);
    const yearNumber = Number(todayKey.slice(0, 4));
    const monthNumber = Number(todayKey.slice(5, 7));
    const prevYear = monthNumber === 1 ? yearNumber - 1 : yearNumber;
    const prevMonth = monthNumber === 1 ? 12 : monthNumber - 1;
    const prevMonthStart = `${prevYear}-${pad2(prevMonth)}-01`;
    const dayOfMonth = Number(todayKey.slice(8, 10));
    const prevMonthLastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    const prevMonthEnd = `${prevYear}-${pad2(prevMonth)}-${pad2(Math.min(dayOfMonth, prevMonthLastDay))}`;
    const lastMonth = sumUsageRange(allDays, prevMonthStart, prevMonthEnd, cutoffMinute);
    const prevMonthFullEnd = `${prevYear}-${pad2(prevMonth)}-${pad2(prevMonthLastDay)}`;
    const lastMonthFull = sumUsageRange(allDays, prevMonthStart, prevMonthFullEnd);
    const monthCompare = buildPeriodComparison(
      thisMonth.total,
      lastMonth.total,
      '上月同期',
      earliestDateKey < prevMonthStart
    );

    let sinceLastRecharge = null;
    if (recharges.length) {
      const lastRecharge = recharges[recharges.length - 1];
      let spentSince = 0;
      for (let index = lastRecharge.index + 1; index < parsed.length; index += 1) {
        const previous = parsed[index - 1];
        const current = parsed[index];
        const gap = current.absoluteMinute - previous.absoluteMinute;
        if (gap <= 0 || gap > MAX_USAGE_GAP_MINUTES) continue;
        spentSince = roundMoney(
          spentSince + Math.max(0, roundMoney(previous.balance - current.balance))
        );
      }
      sinceLastRecharge = spentSince;
    }

    return {
      today,
      yesterday,
      cutoffMinute,
      todayUsed: today.measured ? today.used : null,
      yesterdaySame,
      yesterdayTotal: yesterday.measured ? yesterday.used : null,
      dailyAverage,
      dailyAverageDays,
      runway,
      week: { used: thisWeek.total, previous: lastWeek.total, compare: weekCompare },
      month: { used: thisMonth.total, previous: lastMonth.total, compare: monthCompare },
      lastMonth: {
        used: lastMonthFull.total,
        complete: earliestDateKey <= prevMonthStart
      },
      recharges,
      sinceLastRecharge
    };
  }

  function renderUsageChart(analysis) {
    const chart = buildUsageChart(analysis);
    if (!chart) {
      refs.chart.innerHTML = '';
      refs.chartEmpty.hidden = false;
      refs.chartEmpty.textContent = '至少需要 2 次采集才能生成用量趋势';
      refs.chart.setAttribute('aria-label', '两日累计用电量对比图，数据不足');
      return;
    }

    refs.chart.innerHTML = chart.markup;
    refs.chartEmpty.hidden = true;
    refs.chart.setAttribute('aria-label', chart.label);
  }

  function buildUsageChart(analysis) {
    const todayPoints = analysis.today.samples;
    const yesterdayPoints = analysis.yesterday.samples;
    if (!todayPoints.length && !yesterdayPoints.length) return null;

    const width = 760;
    const height = 220;
    const paddingX = 10;
    const paddingY = 18;
    const plotWidth = width - paddingX * 2;
    const plotHeight = height - paddingY * 2;
    const allPoints = [...todayPoints, ...yesterdayPoints];
    const maximum = Math.max(1, ...allPoints.map((point) => point.value));
    const yMax = Math.ceil(maximum * 2) / 2;
    const xFor = (minute) => paddingX + (minute / 1440) * plotWidth;
    const yFor = (value) => paddingY + (1 - value / yMax) * plotHeight;

    const horizontalGrid = [0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = (paddingY + plotHeight * ratio).toFixed(2);
        return `<line class="mod-electricity-chart-grid" x1="${paddingX}" y1="${y}" x2="${width - paddingX}" y2="${y}"/>`;
      })
      .join('');
    const verticalGrid = [0, 360, 720, 1080, 1440]
      .map((minute) => {
        const x = xFor(minute).toFixed(2);
        return `<line class="mod-electricity-chart-grid" x1="${x}" y1="${paddingY}" x2="${x}" y2="${height - paddingY}"/>`;
      })
      .join('');

    const yesterdayPath = buildLinePath(yesterdayPoints, xFor, yFor);
    const todayPath = buildLinePath(todayPoints, xFor, yFor);
    const todayArea = todayPath
      ? `<path class="mod-electricity-usage-area" d="${todayPath} L ${xFor(todayPoints[todayPoints.length - 1].minute).toFixed(2)} ${height - paddingY} L ${xFor(todayPoints[0].minute).toFixed(2)} ${height - paddingY} Z"/>`
      : '';
    const nowLine = analysis.cutoffMinute === null
      ? ''
      : `<line class="mod-electricity-usage-now" x1="${xFor(analysis.cutoffMinute).toFixed(2)}" y1="${paddingY}" x2="${xFor(analysis.cutoffMinute).toFixed(2)}" y2="${height - paddingY}"/>`;
    const yesterdayMarkup = yesterdayPath
      ? `<path class="mod-electricity-usage-line mod-electricity-usage-line--yesterday" d="${yesterdayPath}"/>`
      : '';
    const todayMarkup = todayPath
      ? `<path class="mod-electricity-usage-line mod-electricity-usage-line--today" d="${todayPath}"/>`
      : '';
    const yesterdayDot = yesterdayPoints.length
      ? `<circle class="mod-electricity-usage-dot mod-electricity-usage-dot--yesterday" cx="${xFor(yesterdayPoints[yesterdayPoints.length - 1].minute).toFixed(2)}" cy="${yFor(yesterdayPoints[yesterdayPoints.length - 1].value).toFixed(2)}" r="3.5"/>`
      : '';
    const todayDot = todayPoints.length
      ? `<circle class="mod-electricity-usage-dot mod-electricity-usage-dot--today" cx="${xFor(todayPoints[todayPoints.length - 1].minute).toFixed(2)}" cy="${yFor(todayPoints[todayPoints.length - 1].value).toFixed(2)}" r="3.5"/>`
      : '';

    const todayText = analysis.todayUsed === null ? '暂无' : formatMoney(analysis.todayUsed);
    const yesterdayText =
      analysis.yesterdaySame === null ? '暂无' : formatMoney(analysis.yesterdaySame);

    return {
      markup: `${horizontalGrid}${verticalGrid}${nowLine}${todayArea}${yesterdayMarkup}${todayMarkup}${yesterdayDot}${todayDot}`,
      label: `两日累计用电量对比图。今日已用 ${todayText}，昨日同期 ${yesterdayText}。`
    };
  }

  function buildLinePath(points, xFor, yFor) {
    if (!points.length) return '';
    return points
      .map((point, index) => {
        const command = index === 0 ? 'M' : 'L';
        return `${command} ${xFor(point.minute).toFixed(2)} ${yFor(point.value).toFixed(2)}`;
      })
      .join(' ');
  }

  function valueAtMinute(samples, cutoffMinute) {
    let value = null;
    for (const sample of samples) {
      if (sample.minute > cutoffMinute) break;
      value = sample.value;
    }
    return value;
  }

  function buildComparison(todayUsed, yesterdaySame) {
    if (todayUsed === null) {
      return { text: '数据积累中', trend: 'none' };
    }
    if (yesterdaySame === null) {
      return { text: '昨日同期数据不足', trend: 'none' };
    }

    const difference = roundMoney(todayUsed - yesterdaySame);
    if (Math.abs(difference) < 0.005) {
      return { text: '与昨日同期持平', trend: 'flat' };
    }
    if (difference > 0) {
      return { text: `较昨日同期多 ${formatMoney(difference)}`, trend: 'more' };
    }
    return { text: `较昨日同期少 ${formatMoney(Math.abs(difference))}`, trend: 'less' };
  }

  function buildPeriodComparison(current, previous, label, coverageOk) {
    if (current === null) {
      return { text: `${label} —`, trend: 'none' };
    }
    if (!coverageOk || previous === null) {
      return { text: `${label} —（数据不足）`, trend: 'none' };
    }
    if (previous <= 0.005) {
      return { text: `${label} ${formatMoney(previous)}`, trend: 'none' };
    }

    const difference = roundMoney(current - previous);
    if (Math.abs(difference) < 0.005) {
      return { text: `${label} ${formatMoney(previous)} · 持平`, trend: 'flat' };
    }
    const percent = Math.round((Math.abs(difference) / previous) * 100);
    const percentText = percent === 0 ? '<1%' : `${percent}%`;
    return {
      text: `${label} ${formatMoney(previous)} · ${difference > 0 ? '多' : '少'} ${percentText}`,
      trend: difference > 0 ? 'more' : 'less'
    };
  }

  function sumUsageRange(allDays, startKey, endKey, cutoffMinute = null) {
    let total = 0;
    let days = 0;
    let cursor = startKey;
    let guard = 0;
    while (cursor <= endKey && guard < 400) {
      const stat = allDays.get(cursor);
      if (stat && stat.measured) {
        if (cutoffMinute !== null && cursor === endKey) {
          const partial = valueAtMinute(stat.samples, cutoffMinute);
          if (partial !== null) {
            total = roundMoney(total + partial);
            days += 1;
          }
        } else {
          total = roundMoney(total + stat.used);
          days += 1;
        }
      }
      cursor = addDaysToKey(cursor, 1);
      guard += 1;
    }
    return { total: days ? total : null, days };
  }

  function addDaysToKey(dateKey, days) {
    const [year, month, day] = dateKey.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + days));
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
  }

  function weekdayOfKey(dateKey) {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  }

  function formatDateShort(dateKey) {
    const [, month, day] = dateKey.split('-');
    return `${Number(month)}月${Number(day)}日`;
  }

  function formatExpectedDate(todayKey, daysLeft) {
    if (daysLeft <= 0) return '今天';
    if (daysLeft === 1) return '明天';
    return formatDateShort(addDaysToKey(todayKey, daysLeft));
  }

  function formatPriceInput(value) {
    return String(Math.round(value * 1000) / 1000);
  }

  function formatKwh(value) {
    if (!Number.isFinite(value) || value < 0) return '—';
    if (value > 0 && value < 0.05) return '<0.1';
    return value.toFixed(1);
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function parseRecordTime(time) {
    const [date, clock] = time.split(' ');
    const [year, month, day] = date.split('-').map(Number);
    const [hour, minute] = clock.split(':').map(Number);
    return {
      date,
      minuteOfDay: hour * 60 + minute,
      absoluteMinute: Date.UTC(year, month - 1, day, hour, minute) / 60000
    };
  }

  function chinaDateKey(date = new Date()) {
    const parts = datePartsFormatter.formatToParts(date);
    const values = {};
    for (const part of parts) {
      if (part.type !== 'literal') values[part.type] = part.value;
    }
    return `${values.year}-${values.month}-${values.day}`;
  }

  function formatMinute(minute) {
    const hours = Math.floor(minute / 60);
    const minutes = minute % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  function formatMoney(value) {
    return moneyFormatter.format(value);
  }

  function roundMoney(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    liveRequestId += 1;
    if (liveAbortController) {
      liveAbortController.abort();
      liveAbortController = null;
    }
    clearTimeout(syncPulseTimer);
    syncPulseTimer = 0;
    numberAnimations.forEach((frame) => cancelAnimationFrame(frame));
    numberAnimations.clear();
    liveLoading = false;
    controller.abort();
  }

  return cleanup;
}
