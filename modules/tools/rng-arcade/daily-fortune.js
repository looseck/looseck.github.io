/* --------------------------------------------------------------------------
   Cabinet: 今日赛博运势 (DAILY_FORTUNE.EXE)
   One fortune per local calendar day; flip card reveal, persisted by date.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON } from '../../../shared/storage.js';
import { createTimers, prefersReducedMotion, randomInt, copyText } from './util.js';

export const id = 'daily-fortune';

const FORTUNE_KEY = 'mod-rng-daily-fortune-v1';
const FLIP_MS = 520;

const FORTUNES = Object.freeze([
  { level: '大吉', title: '欧气爆棚', text: '今天手气在线，摇一摇、抽一抽都容易中；有想试的事，别磨蹭，先动手。', color: { name: '赛博紫', hex: '#c58bff' }, number: 7, good: '抽卡、摇骰子、主动开口', bad: '犹豫不决' },
  { level: '大吉', title: '信号满格', text: '思路像刚重启的路由器一样通畅，适合处理拖了很久的那件事，一次就能收尾。', color: { name: '荧光青', hex: '#64e7ff' }, number: 3, good: '写方案、清待办、做决定', bad: '同时开十个窗口' },
  { level: '中吉', title: '稳步升温', text: '运气不炸，但很稳。按原计划往前走，别被路边的小插曲带偏节奏。', color: { name: '琥珀橙', hex: '#ffb347' }, number: 5, good: '按清单办事、复盘', bad: '临时改计划' },
  { level: '中吉', title: '饭点好运', text: '今天吃上的概率很高，点一份没吃过的东西，很可能意外对胃口。', color: { name: '番茄红', hex: '#ff6b6b' }, number: 8, good: '尝鲜、请自己吃饭', bad: '一边看剧一边吃' },
  { level: '中吉', title: '微风顺路', text: '出门办事会比预想的顺，路上遇到的绿灯比红灯多，早点出发更明显。', color: { name: '薄荷绿', hex: '#74ffd0' }, number: 2, good: '跑腿、骑行、见人', bad: '卡点出门' },
  { level: '小吉', title: '低电量提醒', text: '不是坏运，只是电量一般。今天别硬撑，把事情切成两半，做完一半就歇会儿。', color: { name: '奶油白', hex: '#f4ecdc' }, number: 4, good: '小睡、散步、整理桌面', bad: '通宵硬扛' },
  { level: '小吉', title: '猫猫眷顾', text: '小动物和小朋友今天格外给面子，遇到的毛茸茸都会主动靠近你。', color: { name: '桔猫橙', hex: '#ffa94d' }, number: 6, good: '撸猫、拍照、投喂', bad: '手欠乱逗' },
  { level: '小吉', title: '彩蛋频道', text: '留意不起眼的小角落，可能会刷出一条让你笑出声的消息或彩蛋。', color: { name: '霓虹粉', hex: '#ff6bd6' }, number: 9, good: '翻旧记录、看评论区', bad: '错过消息' },
  { level: '中吉', title: '静音模式', text: '适合安安静静做自己的事，外面的吵闹和你关系不大，戴上耳机就是结界。', color: { name: '夜航蓝', hex: '#5b8cff' }, number: 1, good: '专注、听歌、写东西', bad: '掺和别人的争论' },
  { level: '中吉', title: '回血中', text: '前阵子消耗有点多，今天适合补觉、补水、补顿好的，明天状态会更明显。', color: { name: '天空青', hex: '#5bd6ff' }, number: 12, good: '早睡、喝热水、吃热饭', bad: '报复性熬夜' },
  { level: '小吉', title: '灵感短路', text: '想不出来就先别想，去洗个脸、走两圈，答案会在你不找它的时候冒出来。', color: { name: '电光黄', hex: '#ffe066' }, number: 11, good: '换个环境、随手记', bad: '死磕屏幕' },
  { level: '小吉', title: '钱包结界', text: '今天适合控制一下手，购物车先放一晚上，明早还想要那再买也不迟。', color: { name: '森系绿', hex: '#7bd88f' }, number: 13, good: '列清单、比价', bad: '半夜下单' },
  { level: '平', title: '平稳运行', text: '很普通的一天，没惊喜也没惊吓。把该做的做了，晚上就能心安理得地躺平。', color: { name: '雾灰蓝', hex: '#9fb3c8' }, number: 0, good: '照常作息、吃饭喝水', bad: '盼着天降横财' },
  { level: '平', title: '待机中', text: '运势不抢戏，适合当个安静的观察员。多看少说，能避开不必要的麻烦。', color: { name: '月岩白', hex: '#e6eef5' }, number: 15, good: '观察、记录、倾听', bad: '替人拍板' },
  { level: '中吉', title: '人缘回暖', text: '今天适合联系一个很久没聊的人，一句简单的问候就能把气氛聊热。', color: { name: '蜜桃粉', hex: '#ffb3c7' }, number: 10, good: '发消息、约饭、道谢', bad: '翻旧账' },
  { level: '大吉', title: '天选打工人', text: '效率高得离谱的一天，早上列的三件事，中午前可能就搞定两件半。', color: { name: '曜石黑', hex: '#3a3f5c' }, number: 14, good: '清任务、开新坑、定计划', bad: '随手接新活' }
]);

const TEMPLATE = `
  <div class="mod-df">
    <div class="mod-df-stage">
      <div class="mod-df-card" data-card data-state="idle">
        <div class="mod-df-card__inner">
          <div class="mod-df-face mod-df-face--front">
            <span class="mod-df-front__sigil" aria-hidden="true">✦</span>
            <p class="mod-df-front__title">今日运势还没揭晓</p>
            <p class="mod-df-front__sub">每天一签，本地定数，过了零点才换新</p>
            <span class="mod-df-front__stamp" data-front-date></span>
          </div>
          <div class="mod-df-face mod-df-face--back" data-back>
            <div class="mod-df-back__head">
              <span class="mod-df-level" data-level></span>
              <span class="mod-df-back__date" data-back-date></span>
            </div>
            <h4 class="mod-df-title" data-title></h4>
            <p class="mod-df-text" data-text></p>
            <dl class="mod-df-meta">
              <div class="mod-df-meta__item">
                <dt>幸运色</dt>
                <dd><i class="mod-df-swatch" data-swatch aria-hidden="true"></i><span data-color-name></span></dd>
              </div>
              <div class="mod-df-meta__item">
                <dt>幸运数</dt>
                <dd data-number></dd>
              </div>
              <div class="mod-df-meta__item mod-df-meta__item--wide">
                <dt>宜</dt>
                <dd data-good></dd>
              </div>
              <div class="mod-df-meta__item mod-df-meta__item--wide">
                <dt>忌</dt>
                <dd data-bad></dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
      <p class="mod-df-live" data-live role="status" aria-live="polite"></p>
    </div>
    <p class="mod-df-note" data-note>每日 0 点刷新，同一天只抽一次，结果只存在这台设备上。</p>
    <div class="mod-df-actions">
      <button type="button" class="mod-df-btn mod-df-btn--primary" data-draw>抽今日签</button>
      <button type="button" class="mod-df-btn" data-copy disabled>复制签文</button>
    </div>
  </div>
`;

function todayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return { key: `${y}-${m}-${d}`, label: `${y}.${m}.${d}` };
}

function formatFortune(fortune, dateLabel) {
  return [
    `【今日赛博运势 · ${dateLabel}】`,
    `${fortune.level}｜${fortune.title}`,
    fortune.text,
    `幸运色：${fortune.color.name}　幸运数：${fortune.number}`,
    `宜：${fortune.good}　忌：${fortune.bad}`
  ].join('\n');
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-df');
  const card = host.querySelector('[data-card]');
  const frontDate = host.querySelector('[data-front-date]');
  const backDate = host.querySelector('[data-back-date]');
  const levelEl = host.querySelector('[data-level]');
  const titleEl = host.querySelector('[data-title]');
  const textEl = host.querySelector('[data-text]');
  const swatchEl = host.querySelector('[data-swatch]');
  const colorNameEl = host.querySelector('[data-color-name]');
  const numberEl = host.querySelector('[data-number]');
  const goodEl = host.querySelector('[data-good]');
  const badEl = host.querySelector('[data-bad]');
  const liveEl = host.querySelector('[data-live]');
  const noteEl = host.querySelector('[data-note]');
  const drawBtn = host.querySelector('[data-draw]');
  const copyBtn = host.querySelector('[data-copy]');

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const today = todayKey();
  frontDate.textContent = today.label;
  let current = null;
  let revealed = false;
  let flipping = false;

  if (!root) return () => {};

  function paint(fortune) {
    levelEl.textContent = fortune.level;
    levelEl.dataset.level = fortune.level;
    titleEl.textContent = fortune.title;
    textEl.textContent = fortune.text;
    swatchEl.style.background = fortune.color.hex;
    colorNameEl.textContent = fortune.color.name;
    numberEl.textContent = String(fortune.number);
    goodEl.textContent = fortune.good;
    badEl.textContent = fortune.bad;
    backDate.textContent = today.label;
    current = fortune;
  }

  function settle(fortune, { animate }) {
    revealed = true;
    flipping = false;
    paint(fortune);
    card.dataset.state = 'revealed';
    drawBtn.textContent = '今日已抽';
    drawBtn.disabled = true;
    copyBtn.disabled = false;
    liveEl.textContent = `今日签：${fortune.level} · ${fortune.title}`;
    noteEl.textContent = '今日运势已定，明天零点后再来抽新的。';
    if (animate && !prefersReducedMotion()) {
      card.classList.add('is-flipped');
    } else {
      card.classList.add('is-flipped', 'is-instant');
      void card.offsetWidth;
      card.classList.remove('is-instant');
    }
  }

  function draw() {
    if (revealed || flipping) return;
    flipping = true;
    drawBtn.disabled = true;
    liveEl.textContent = '正在翻牌……';
    const index = randomInt(FORTUNES.length);
    writeJSON(FORTUNE_KEY, { date: today.key, index });
    const fortune = FORTUNES[index];
    if (prefersReducedMotion()) {
      settle(fortune, { animate: false });
      sound('fortuneReveal', { level: fortune.level });
      return;
    }
    sound('fortuneDraw');
    timers.set(() => {
      settle(fortune, { animate: true });
      // The card shows its back halfway through the 520ms flip; chime in then.
      sound('fortuneReveal', { level: fortune.level, delay: 0.24 });
    }, 90);
  }

  function loadToday() {
    const saved = readJSON(FORTUNE_KEY, null);
    if (!saved || saved.date !== today.key) return;
    const index = Number(saved.index);
    if (!Number.isInteger(index) || index < 0 || index >= FORTUNES.length) return;
    settle(FORTUNES[index], { animate: false });
  }

  drawBtn.addEventListener('click', draw, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!current) return;
    const ok = await copyText(formatFortune(current, today.label));
    if (ok) sound('copyOk');
    copyBtn.textContent = ok ? '已复制' : '复制失败';
    timers.set(() => {
      if (copyBtn.isConnected) copyBtn.textContent = '复制签文';
    }, 1600);
  }, { signal });

  loadToday();

  return function cleanup() {
    timers.clearAll();
    flipping = false;
    abort.abort();
  };
}