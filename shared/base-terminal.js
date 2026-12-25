/* ==========================================================================
   Base terminal — about page status HUD
   --------------------------------------------------------------------------
   Local-only widget: clock, greeting, build day, module counts, time-left
   progress and a quote-of-the-day. No network requests, no continuous rAF.
   A single timeout aligned to the next minute refreshes the panel, and it is
   paused while the about view is hidden or the tab is in the background.
   ========================================================================== */

import { GAMES, TOOLS, SITE_FACTS } from '../data.js';

const QUOTES = Object.freeze([
  { text: '慎终如始，则无败事。', source: '《道德经》' },
  { text: '路漫漫其修远兮，吾将上下而求索。', source: '屈原《离骚》' },
  { text: '纸上得来终觉浅，绝知此事要躬行。', source: '陆游《冬夜读书示子聿》' },
  { text: '长风破浪会有时，直挂云帆济沧海。', source: '李白《行路难》' },
  { text: '不积跬步，无以至千里；不积小流，无以成江海。', source: '荀子《劝学》' },
  { text: '山重水复疑无路，柳暗花明又一村。', source: '陆游《游山西村》' },
  { text: '博观而约取，厚积而薄发。', source: '苏轼《稼说送张琥》' },
  { text: '知不足，然后能自反也；知困，然后能自强也。', source: '《礼记·学记》' },
  { text: '千里之行，始于足下。', source: '《道德经》' },
  { text: '工欲善其事，必先利其器。', source: '《论语·卫灵公》' },
  { text: '知之为知之，不知为不知，是知也。', source: '《论语·为政》' },
  { text: 'Talk is cheap. Show me the code.', source: 'Linus Torvalds' },
  { text: 'Simplicity is prerequisite for reliability.', source: 'Edsger W. Dijkstra' },
  { text: 'The best way to predict the future is to invent it.', source: 'Alan Kay' },
  { text: 'First, solve the problem. Then, write the code.', source: 'John Johnson' },
  { text: 'Make it work, make it right, make it fast.', source: 'Kent Beck' },
  { text: 'Stay hungry, stay foolish.', source: 'Steve Jobs' },
  {
    text: 'Programs must be written for people to read, and only incidentally for machines to execute.',
    source: 'Harold Abelson & Gerald Jay Sussman'
  }
]);

const WEEKDAYS = Object.freeze(['周日', '周一', '周二', '周三', '周四', '周五', '周六']);
const DAY_MS = 24 * 60 * 60 * 1000;

const pad2 = (value) => String(value).padStart(2, '0');

function parseLocalDate(value) {
  const [year, month, day] = String(value).split('-').map(Number);
  return new Date(year, month - 1, day);
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getGreeting(hour) {
  if (hour >= 5 && hour < 11) return '早上好';
  if (hour >= 11 && hour < 14) return '中午好';
  if (hour >= 14 && hour < 18) return '下午好';
  if (hour >= 18 && hour < 23) return '晚上好';
  return '夜深了';
}

export function getBuildDay(date = new Date(), launchedAt = SITE_FACTS.launchedAt) {
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const launch = parseLocalDate(launchedAt);
  return Math.max(1, Math.floor((today - launch) / DAY_MS) + 1);
}

export function getDailyQuote(date = new Date()) {
  const dayNumber = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS
  );
  return QUOTES[((dayNumber % QUOTES.length) + QUOTES.length) % QUOTES.length];
}

function formatRemaining(remainingDays, remainingPct) {
  const pct = `${remainingPct.toFixed(1)}%`;
  return remainingDays === 0
    ? `最后一天 · 剩余 ${pct}`
    : `还剩 ${remainingDays} 天 · 剩余 ${pct}`;
}

export function getTimeProgress(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  const yearTotal = isLeapYear(year) ? 366 : 365;
  const dayOfYear = Math.floor(
    (Date.UTC(year, month, day) - Date.UTC(year, 0, 1)) / DAY_MS
  ) + 1;
  const yearElapsed = (dayOfYear / yearTotal) * 100;
  const yearRemainingDays = yearTotal - dayOfYear;
  const yearRemaining = 100 - yearElapsed;

  const monthTotal = new Date(year, month + 1, 0).getDate();
  const monthElapsed = (day / monthTotal) * 100;
  const monthRemainingDays = monthTotal - day;
  const monthRemaining = 100 - monthElapsed;

  const weekIndex = (date.getDay() + 6) % 7; // Monday = 0
  const weekElapsedDays = weekIndex + 1;
  const weekElapsed = (weekElapsedDays / 7) * 100;
  const weekRemainingDays = 7 - weekElapsedDays;
  const weekRemaining = 100 - weekElapsed;

  return {
    year: {
      elapsedPct: yearElapsed,
      ariaValue: Math.round(yearElapsed),
      label: formatRemaining(yearRemainingDays, yearRemaining)
    },
    month: {
      elapsedPct: monthElapsed,
      ariaValue: Math.round(monthElapsed),
      label: formatRemaining(monthRemainingDays, monthRemaining)
    },
    week: {
      elapsedPct: weekElapsed,
      ariaValue: Math.round(weekElapsed),
      label: formatRemaining(weekRemainingDays, weekRemaining)
    }
  };
}

export function initBaseTerminal() {
  const root = document.querySelector('[data-base-terminal]');
  const emptyController = { setActive() {}, refresh() {} };
  if (!(root instanceof HTMLElement)) return emptyController;

  const clockEl = root.querySelector('[data-terminal-clock]');
  const dateEl = root.querySelector('[data-terminal-date]');
  const greetingEl = root.querySelector('[data-terminal-greeting]');
  const uptimeEl = root.querySelector('[data-terminal-uptime]');
  const modulesEl = root.querySelector('[data-terminal-modules]');
  const quoteEl = root.querySelector('[data-terminal-quote]');
  const quoteSourceEl = root.querySelector('[data-terminal-quote-source]');
  const progressEls = new Map(
    Array.from(root.querySelectorAll('[data-progress]')).map((element) => [
      element.dataset.progress,
      element
    ])
  );

  let active = document.body.dataset.view === 'about';
  let timer = 0;

  function renderProgress() {
    const progress = getTimeProgress(new Date());
    progressEls.forEach((element, key) => {
      const data = progress[key];
      if (!data) return;
      const fill = element.querySelector('[data-progress-fill]');
      const bar = element.querySelector('[data-progress-bar]');
      const label = element.querySelector('[data-progress-label]');
      if (fill instanceof HTMLElement) {
        fill.style.width = `${data.elapsedPct.toFixed(2)}%`;
      }
      if (bar instanceof HTMLElement) {
        bar.setAttribute('aria-valuenow', String(data.ariaValue));
      }
      if (label) label.textContent = data.label;
    });
  }

  function render() {
    const now = new Date();
    const quote = getDailyQuote(now);

    if (clockEl) clockEl.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    if (dateEl) {
      dateEl.textContent = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${WEEKDAYS[now.getDay()]}`;
    }
    if (greetingEl) greetingEl.textContent = `${getGreeting(now.getHours())}，欢迎回到基地。`;
    if (uptimeEl) uptimeEl.textContent = `建站第 ${getBuildDay(now)} 天`;
    if (modulesEl) {
      modulesEl.textContent = `${pad2(GAMES.length)} GAMES · ${pad2(TOOLS.length)} TOOL · ${SITE_FACTS.galleryHeroes} HEROES`;
    }
    if (quoteEl) quoteEl.textContent = `“${quote.text}”`;
    if (quoteSourceEl) quoteSourceEl.textContent = `—— ${quote.source}`;

    renderProgress();
  }

  function clearTimer() {
    if (timer) {
      window.clearTimeout(timer);
      timer = 0;
    }
  }

  function schedule() {
    clearTimer();
    if (!active || document.hidden) return;
    const delay = 60000 - (Date.now() % 60000) + 120;
    timer = window.setTimeout(() => {
      render();
      schedule();
    }, delay);
  }

  function setActive(view) {
    const nextActive = view === 'about';
    if (nextActive === active) {
      if (nextActive && !timer) schedule();
      return;
    }
    active = nextActive;
    if (active) {
      render();
      schedule();
    } else {
      clearTimer();
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      clearTimer();
      return;
    }
    if (active) {
      render();
      schedule();
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  render();
  schedule();

  return {
    setActive,
    refresh() {
      if (active) render();
    }
  };
}