/* --------------------------------------------------------------------------
   Module: cyber-muyu (电子木鱼 / 赛博功德舱)
   Local-only tapping toy: knock the jade cyber woodfish or tap the holographic
   fat fish, stack today's merits / combo, crit for 10× combo merits, draw a
   fortune every 10 merits. State stays on this device; audio is synthesized on
   demand. No dependencies, no persistent rAF, no external art.
   -------------------------------------------------------------------------- */

import { initModeIndicator } from '../../shared/mode-indicator.js';

export const id = 'cyber-muyu';
export const title = '电子木鱼';
export const status = 'available';

export const CYBER_MUYU_CONFIG = Object.freeze({
  comboWindow: 1600,
  fortuneEvery: 10,
  critChance: 0.1,
  critPity: 10,
  critMultiplier: 10,
  critMaxGain: 100000,
  maxParticles: 48,
  fountainMaxHeight: 132,
  fountainMaxWidth: 78,
  fountainMaxParticles: 16,
  milestones: Object.freeze([10, 20, 50])
});

const STORE_KEY = 'mod-cyber-muyu-v1';
const COMBO_WINDOW = CYBER_MUYU_CONFIG.comboWindow;
const FORTUNE_EVERY = CYBER_MUYU_CONFIG.fortuneEvery;
const CRIT = {
  chance: CYBER_MUYU_CONFIG.critChance,
  pity: CYBER_MUYU_CONFIG.critPity,
  multiplier: CYBER_MUYU_CONFIG.critMultiplier,
  maxGain: CYBER_MUYU_CONFIG.critMaxGain
};
const MAX_PARTICLES = CYBER_MUYU_CONFIG.maxParticles;
const FOUNTAIN = {
  maxHeight: CYBER_MUYU_CONFIG.fountainMaxHeight,
  maxWidth: CYBER_MUYU_CONFIG.fountainMaxWidth,
  maxParticles: CYBER_MUYU_CONFIG.fountainMaxParticles
};
const MILESTONES = new Set(CYBER_MUYU_CONFIG.milestones);

const FORTUNES = Object.freeze([
  '今日宜摸鱼，忌打开需求文档。',
  '敲一下功德 +1，回工位焦虑 -3。',
  '大肥鱼正在替你挡住今天的临时需求。',
  '签运小吉：适合把“收到”改成“稍后处理”。',
  '今日忌开会，宜带薪思考人生。',
  '烦恼像缓存，敲两下就清空。',
  '你敲的不是木鱼，是打工人的精神防抖。',
  '今日有鱼气，摸鱼不心虚。',
  '愿今天的 Bug 都自愈，愿明天的周报自动生成。',
  '大肥鱼说：先喘口气，再继续游。',
  '功德不必太多，够撑到下班就好。',
  '今日宜喝奶茶，忌看余额。',
  '连击再高，也高不过老板画的饼。',
  '今天适合准时下班，不适合自我感动。',
  '心静自然凉，工位自然烫。',
  '大肥鱼认证：你已连续呼吸很久，真棒。',
  '今日宜清空待办，忌清空购物车。',
  '敲木鱼三下，把“在吗”敲成“已读不回”。'
]);

const MILESTONE_FORTUNES = Object.freeze([
  '功德圆满：今日连击护体，Bug 自动退散。',
  '莲开见喜：这一签专给坚持敲到现在的你。',
  '大肥鱼跃出水面：今天的你，功德与鱼气双满。',
  '赛博法阵已亮：宜准时下班，忌主动加班。'
]);

const SIGIL_SVG = `
  <svg viewBox="0 0 320 320" fill="none" aria-hidden="true">
    <circle cx="160" cy="160" r="142" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 9" opacity=".62"/>
    <circle cx="160" cy="160" r="118" stroke="currentColor" stroke-width="1.6" opacity=".55"/>
    <circle cx="160" cy="160" r="76" stroke="currentColor" stroke-width="1.2" stroke-dasharray="10 6" opacity=".68"/>
    <circle cx="160" cy="160" r="34" stroke="currentColor" stroke-width="1.6" opacity=".7"/>
    <g opacity=".62" stroke="currentColor" stroke-width="1.2">
      <path d="M160 18v40M160 262v40M18 160h40M262 160h40"/>
      <path d="M59 59l28 28M233 233l28 28M261 59l-28 28M87 233l-28 28"/>
    </g>
    <g opacity=".7" stroke="currentColor" stroke-width="1.4">
      <path d="M160 54c22 26 34 48 34 70 0 24-15 42-34 42s-34-18-34-42c0-22 12-44 34-70Z"/>
      <path d="M76 108c28-6 52 0 70 18 18 18 24 42 18 70"/>
      <path d="M244 108c-28-6-52 0-70 18-18 18-24 42-18 70"/>
      <path d="M84 218c24-16 50-18 76-8 26-10 52-8 76 8"/>
      <path d="M160 166c-10 18-12 36 0 54 12-18 10-36 0-54Z"/>
    </g>
    <g fill="currentColor" opacity=".65">
      <circle cx="160" cy="160" r="5"/>
      <rect x="56" y="156" width="9" height="9" rx="1"/>
      <rect x="255" y="156" width="9" height="9" rx="1"/>
      <rect x="156" y="52" width="9" height="9" rx="1"/>
      <rect x="156" y="259" width="9" height="9" rx="1"/>
    </g>
  </svg>`;

const LOTUS_SVG = `
  <svg viewBox="0 0 360 240" fill="none" aria-hidden="true">
    <g stroke="currentColor" stroke-width="2" stroke-linejoin="round">
      <path d="M180 122c-18-30-24-64-4-98 26 28 30 62 4 98Z" fill="rgba(255,207,122,.16)"/>
      <path d="M180 122c-46-16-78-44-86-84 46 9 80 38 86 84Z" fill="rgba(125,255,212,.1)"/>
      <path d="M180 122c46-16 78-44 86-84-46 9-80 38-86 84Z" fill="rgba(255,207,122,.12)"/>
      <path d="M180 122c-62 0-106-18-134-50 52-4 102 10 134 50Z" fill="rgba(125,255,212,.08)"/>
      <path d="M180 122c62 0 106-18 134-50-52-4-102 10-134 50Z" fill="rgba(255,207,122,.1)"/>
      <path d="M180 122c-34 0-64 14-86 42 38 6 68-8 86-42Z" fill="rgba(125,255,212,.12)"/>
      <path d="M180 122c34 0 64 14 86 42-38 6-68-8-86-42Z" fill="rgba(255,207,122,.12)"/>
      <ellipse cx="180" cy="125" rx="20" ry="10" fill="rgba(255,240,190,.25)"/>
    </g>
  </svg>`;

const TEMPLATE = `
  <section class="mod-cm-root" data-skin="woodfish" data-stealth="false" aria-label="电子木鱼功德舱">
    <header class="mod-cm-head">
      <div class="mod-cm-head__copy">
        <p class="mod-cm-kicker">CYBER_MUYU // MERIT_TERMINAL</p>
        <p class="mod-cm-sub">电子木鱼 · 赛博功德舱：敲木鱼或大肥鱼攒今日功德，连击可触发功德暴击，每 10 功德自动求一支赛博签。</p>
      </div>
      <div class="mod-cm-badges" aria-hidden="true">
        <span class="mod-cm-badge">LOCAL ONLY</span>
        <span class="mod-cm-badge">WEB AUDIO</span>
        <span class="mod-cm-badge mod-cm-badge--gold">MERIT GOLD</span>
      </div>
    </header>

    <div class="mod-cm-shell">
      <div class="mod-cm-topbar">
        <div class="mod-cm-skins" role="group" aria-label="选择敲击对象">
          <span class="mod-cm-indicator" data-cm-skin-indicator aria-hidden="true"></span>
          <button type="button" class="mod-cm-skin" data-cm-skin-btn="woodfish" aria-pressed="true">木鱼</button>
          <button type="button" class="mod-cm-skin" data-cm-skin-btn="fatfish" aria-pressed="false">大肥鱼</button>
        </div>
        <div class="mod-cm-tools" role="group" aria-label="功德舱设置">
          <button type="button" class="mod-cm-toggle" data-cm-stealth aria-pressed="false">
            <span class="mod-cm-led" aria-hidden="true"></span>
            <span>摸鱼模式</span>
          </button>
          <button type="button" class="mod-cm-toggle mod-cm-toggle--sound" data-cm-sound aria-pressed="true">
            <span class="mod-cm-led" aria-hidden="true"></span>
            <span data-cm-sound-label>音效 开</span>
          </button>
          <button type="button" class="mod-cm-toggle mod-cm-toggle--vibrate" data-cm-vibrate aria-pressed="true">
            <span class="mod-cm-led" aria-hidden="true"></span>
            <span data-cm-vibrate-label>震动 开</span>
          </button>
        </div>
      </div>

      <div class="mod-cm-stage" data-cm-stage>
        <div class="mod-cm-aura" aria-hidden="true"></div>
        <div class="mod-cm-grid" aria-hidden="true"></div>
        <div class="mod-cm-sigil" aria-hidden="true">${SIGIL_SVG}</div>
        <div class="mod-cm-motes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div class="mod-cm-scanlines" aria-hidden="true"></div>
        <button type="button" class="mod-cm-hit" data-cm-hit aria-label="敲一下木鱼">
          <span class="mod-cm-ripples" data-cm-ripples aria-hidden="true"></span>
          <span class="mod-cm-combo-badge" data-cm-combo-badge aria-hidden="true">
            <span class="mod-cm-combo-badge__led"></span>
            <span data-cm-combo-text>连击待机</span>
            <span class="mod-cm-combo-meter"><i data-cm-combo-meter></i></span>
          </span>
          <span class="mod-cm-fx mod-cm-fx--back" data-cm-particles aria-hidden="true"></span>
          <span class="mod-cm-jet" data-cm-jet aria-hidden="true"></span>
          <span class="mod-cm-rainbow" data-cm-rainbow aria-hidden="true"></span>
          <span class="mod-cm-sigil-burst" data-cm-burst aria-hidden="true">${LOTUS_SVG}</span>
          <span class="mod-cm-figure mod-cm-figure--woodfish" aria-hidden="true">
            <svg viewBox="0 0 280 210" fill="none">
              <defs>
                <radialGradient id="cmWoodBody" cx="40%" cy="28%" r="82%">
                  <stop offset="0" stop-color="#2d6a68"/>
                  <stop offset=".38" stop-color="#143d48"/>
                  <stop offset=".72" stop-color="#0a1c2b"/>
                  <stop offset="1" stop-color="#050b15"/>
                </radialGradient>
                <linearGradient id="cmWoodRim" x1="34" y1="58" x2="242" y2="164" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stop-color="#ffe7a6"/>
                  <stop offset=".48" stop-color="#ffcf7a"/>
                  <stop offset="1" stop-color="#6cf7e2"/>
                </linearGradient>
                <linearGradient id="cmWoodSlot" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stop-color="#050912"/>
                  <stop offset="1" stop-color="#102a36"/>
                </linearGradient>
                <filter id="cmWoodGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2.2" result="b"/>
                  <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
              </defs>
              <ellipse cx="140" cy="184" rx="102" ry="13" fill="rgba(125,255,212,0.12)"/>
              <ellipse cx="140" cy="182" rx="66" ry="7" fill="rgba(255,207,122,0.18)"/>
              <path d="M46 122c0-40 39-70 94-70s94 30 94 70c0 34-25 55-62 59-11 1-21-2-30-8-9 6-19 9-30 8-37-4-66-25-66-59Z" fill="url(#cmWoodBody)" stroke="url(#cmWoodRim)" stroke-width="4" stroke-linejoin="round"/>
              <path d="M78 116c18-26 49-38 82-34 23 3 41 14 52 31" stroke="rgba(125,255,212,.28)" stroke-width="3" stroke-linecap="round"/>
              <path d="M112 132c16 13 42 13 58 0-5 24-53 24-58 0Z" fill="url(#cmWoodSlot)" stroke="#ffcf7a" stroke-width="3" stroke-linejoin="round"/>
              <path d="M121 141c12-5 28-5 40 0" stroke="#ffcf7a" stroke-width="2" stroke-linecap="round" opacity=".75"/>
              <g class="mod-cm-gold-line" filter="url(#cmWoodGlow)">
                <path d="M64 129h24l10 10h20M216 126h-20l-9 9h-18" stroke="#ffcf7a" stroke-width="2.4" stroke-linecap="square"/>
                <path d="M76 104l14-12h24M204 104l-14-12h-24" stroke="#6cf7e2" stroke-width="2.2" stroke-linecap="square"/>
                <circle cx="64" cy="129" r="3.5" fill="#ffcf7a"/>
                <circle cx="216" cy="126" r="3.5" fill="#ffcf7a"/>
                <rect x="96" y="88" width="8" height="8" fill="#6cf7e2"/>
                <rect x="176" y="88" width="8" height="8" fill="#ffcf7a"/>
                <path d="M140 70v20M132 78h16" stroke="#ffcf7a" stroke-width="2.2"/>
              </g>
              <path d="M112 112c0-5 4-9 9-9s9 4 9 9-4 9-9 9-9-4-9-9Z" fill="#061019" stroke="#6cf7e2" stroke-width="2.4"/>
              <circle cx="121" cy="112" r="3" fill="#6cf7e2"/>
              <path d="M168 112c0-5 4-9 9-9s9 4 9 9-4 9-9 9-9-4-9-9Z" fill="#061019" stroke="#6cf7e2" stroke-width="2.4"/>
              <circle cx="177" cy="112" r="3" fill="#ffcf7a"/>
              <path d="M146 50c12-5 21-15 21-29 14 8 20 23 12 38" stroke="#ffcf7a" stroke-width="4" stroke-linecap="square" stroke-linejoin="round"/>
              <path d="M140 44l8-8 8 8-8 8Z" fill="#6cf7e2" opacity=".85"/>
            </svg>
          </span>
          <span class="mod-cm-figure mod-cm-figure--fatfish" aria-hidden="true">
            <svg viewBox="0 0 320 220" fill="none">
              <defs>
                <radialGradient id="cmFishBody" cx="38%" cy="28%" r="82%">
                  <stop offset="0" stop-color="#2a6f8d"/>
                  <stop offset=".36" stop-color="#16405f"/>
                  <stop offset=".72" stop-color="#0c233f"/>
                  <stop offset="1" stop-color="#060f22"/>
                </radialGradient>
                <linearGradient id="cmFishBelly" x1="116" y1="112" x2="226" y2="184" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stop-color="#c9fff3" stop-opacity=".9"/>
                  <stop offset=".55" stop-color="#68e8df" stop-opacity=".62"/>
                  <stop offset="1" stop-color="#2c7e9d" stop-opacity=".18"/>
                </linearGradient>
                <linearGradient id="cmFishRim" x1="38" y1="42" x2="282" y2="184" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stop-color="#ffcf7a"/>
                  <stop offset=".42" stop-color="#7dffd4"/>
                  <stop offset="1" stop-color="#5be7ff"/>
                </linearGradient>
                <linearGradient id="cmFishFin" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stop-color="#ffcf7a" stop-opacity=".92"/>
                  <stop offset="1" stop-color="#5be7ff" stop-opacity=".52"/>
                </linearGradient>
                <filter id="cmFishGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2" result="b"/>
                  <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
              </defs>
              <ellipse cx="160" cy="194" rx="124" ry="13" fill="rgba(125,255,212,0.14)"/>
              <g class="mod-cm-fish-tail">
                <path d="M258 120c18-18 38-28 58-30-4 22-16 40-36 52 16 10 28 28 32 50-24-2-44-12-58-30-8 8-16 12-26 16l4-58c10 3 18 3 26 0Z" fill="url(#cmFishBody)" stroke="url(#cmFishRim)" stroke-width="4" stroke-linejoin="round"/>
                <path d="M270 122c14-10 26-14 38-15M270 164c12 8 24 14 38 16" stroke="#ffcf7a" stroke-width="2.4" stroke-linecap="square" opacity=".8"/>
                <path d="M286 142l16 9-16 9Z" fill="#7dffd4" opacity=".8"/>
              </g>
              <path d="M52 118c12-44 52-72 102-72 42 0 76 15 102 47 14 18 22 34 22 46 0 28-38 52-116 53-66 1-104-24-110-74Z" fill="url(#cmFishBody)" stroke="url(#cmFishRim)" stroke-width="4.5" stroke-linejoin="round"/>
              <path d="M88 132c28-12 66-14 108-4 26 6 48 18 64 34-32 16-78 23-128 14-24-4-40-16-44-44Z" fill="url(#cmFishBelly)" opacity=".85"/>
              <path d="M108 142c22 8 48 11 78 8M126 156c20 5 42 5 64 1" stroke="#eafff9" stroke-width="2.2" stroke-linecap="square" opacity=".42"/>
              <g class="mod-cm-fish-gold" filter="url(#cmFishGlow)">
                <path d="M92 92c18-20 42-30 70-28M180 70c22 4 40 14 54 30" stroke="#ffcf7a" stroke-width="2.4" stroke-linecap="square" opacity=".75"/>
                <path d="M154 84l12-12 12 12-12 12Z" fill="#ffcf7a" opacity=".9"/>
                <path d="M112 110h22l8 8h24" stroke="#6cf7e2" stroke-width="2.2" stroke-linecap="square"/>
                <rect x="214" y="108" width="8" height="8" fill="#ffcf7a"/>
                <rect x="228" y="120" width="8" height="8" fill="#7dffd4"/>
              </g>
              <path d="M124 88c0-10 8-18 18-18s18 8 18 18-8 18-18 18-18-8-18-18Z" fill="#061019" stroke="#7dffd4" stroke-width="3"/>
              <circle cx="142" cy="88" r="8" fill="#0c2a3e" stroke="#ffcf7a" stroke-width="2"/>
              <circle cx="144" cy="86" r="3.4" fill="#fff6d8"/>
              <path d="M130 80c5-4 11-5 17-3" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>
              <path d="M172 136c12-12 26-18 42-16-4 16-14 28-32 34-4-6-8-12-10-18Z" fill="url(#cmFishFin)" stroke="#7dffd4" stroke-width="2.4" stroke-linejoin="round"/>
              <path d="M148 46c8-14 20-22 36-24-2 14-8 26-20 34" fill="url(#cmFishFin)" stroke="#ffcf7a" stroke-width="3" stroke-linejoin="round"/>
              <path d="M74 118c8-4 14-4 20 0M74 128c8 4 14 4 20 0" stroke="#ffcf7a" stroke-width="2.4" stroke-linecap="round"/>
            </svg>
          </span>
          <span class="mod-cm-mallet" aria-hidden="true">
            <svg viewBox="0 0 112 66" fill="none">
              <defs>
                <linearGradient id="cmMalletHead" x1="8" y1="8" x2="50" y2="58" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stop-color="#ffe9b0"/>
                  <stop offset=".45" stop-color="#ffcf7a"/>
                  <stop offset="1" stop-color="#2a7f86"/>
                </linearGradient>
                <linearGradient id="cmMalletHandle" x1="48" y1="24" x2="108" y2="52" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stop-color="#194253"/>
                  <stop offset="1" stop-color="#0a1827"/>
                </linearGradient>
              </defs>
              <path d="M44 30l60 20-5 10-61-19Z" fill="url(#cmMalletHandle)" stroke="#6cf7e2" stroke-width="2.5" stroke-linejoin="round"/>
              <path d="M84 43l8 3-3 7-8-3Z" fill="#ffcf7a"/>
              <rect x="8" y="10" width="44" height="42" rx="4" fill="url(#cmMalletHead)" stroke="#fff1c9" stroke-width="3"/>
              <rect x="14" y="16" width="14" height="10" fill="#fff4cf" opacity=".8"/>
              <rect x="32" y="34" width="12" height="14" fill="#102635"/>
              <rect x="16" y="38" width="10" height="10" fill="#6cf7e2"/>
              <path d="M8 20h44M8 42h44" stroke="#102635" stroke-width="1.6" opacity=".45"/>
              <rect x="51" y="27" width="7" height="18" rx="1" fill="#ffcf7a" stroke="#102635" stroke-width="1.8"/>
            </svg>
          </span>
          <span class="mod-cm-fx mod-cm-fx--front" data-cm-sparks aria-hidden="true"></span>
          <span class="mod-cm-pop" data-cm-pop aria-hidden="true"></span>
          <span class="mod-cm-crit-pop" data-cm-crit-pop aria-hidden="true"></span>
          <span class="mod-cm-milestone" data-cm-milestone hidden aria-hidden="true"></span>
        </button>
        <p class="mod-cm-hint">点击舞台或按空格敲击 · 1.6 秒不敲断连 · 功德自动存本机</p>
      </div>

      <div class="mod-cm-hud" data-cm-hud aria-live="polite">
        <div class="mod-cm-stat mod-cm-stat--merit">
          <span>今日功德</span>
          <strong data-cm-merits>0</strong>
          <i class="mod-cm-stat__code" aria-hidden="true">MERIT.LOG</i>
        </div>
        <div class="mod-cm-stat mod-cm-stat--combo">
          <span>当前连击</span>
          <strong data-cm-combo>×0</strong>
          <i class="mod-cm-stat__code" aria-hidden="true">COMBO.IN</i>
        </div>
        <div class="mod-cm-stat mod-cm-stat--best">
          <span>最高连击</span>
          <strong data-cm-best>×0</strong>
          <i class="mod-cm-stat__code" aria-hidden="true">BEST.PEAK</i>
        </div>
      </div>

      <section class="mod-cm-fortune" data-cm-fortune aria-live="polite">
        <span class="mod-cm-fortune__scan" aria-hidden="true"></span>
        <div class="mod-cm-fortune__head">
          <span class="mod-cm-fortune__tag">FORTUNE // 今日签文 <i>每 ${FORTUNE_EVERY} 功德自动求签</i></span>
          <button type="button" class="mod-cm-draw" data-cm-draw>求一签</button>
        </div>
        <p class="mod-cm-fortune__text" data-cm-fortune-text>先敲三下，签文正在路上…</p>
      </section>

      <p class="mod-cm-stealth-note" data-cm-stealth-note hidden>摸鱼模式已开启 · 数字与签文面板已隐藏，连击倒计时暂停，只保留敲击动画（仍会继续累计）。</p>
      <p class="mod-cm-status" data-cm-status role="status">准备就绪 · 敲一下试试</p>
    </div>
  </section>
`;

function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function safeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function loadState() {
  const today = localDateKey();
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') throw new Error('empty');
    const sameDay = raw.date === today;
    return {
      date: today,
      merits: sameDay ? safeNumber(raw.merits, 0) : 0,
      bestCombo: sameDay ? safeNumber(raw.bestCombo, 0) : 0,
      skin: raw.skin === 'fatfish' ? 'fatfish' : 'woodfish',
      sound: raw.sound !== false,
      vibrate: raw.vibrate !== false
    };
  } catch {
    return { date: today, merits: 0, bestCombo: 0, skin: 'woodfish', sound: true, vibrate: true };
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      date: state.date,
      merits: state.merits,
      bestCombo: state.bestCombo,
      skin: state.skin,
      sound: state.sound,
      vibrate: state.vibrate
    }));
  } catch {
    /* Private mode or storage full: keep the session running in memory. */
  }
}

function createKnocker() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;

  function ensure() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtor();
        master = ctx.createGain();
        master.gain.value = 0.42;
        master.connect(ctx.destination);
        const length = Math.floor(ctx.sampleRate * 0.2);
        noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const channel = noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) {
          channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
        }
      } catch {
        ctx = null;
        master = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(start, duration, gainValue, type, fromFreq, toFreq = fromFreq) {
    if (!ctx || !master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromFreq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(toFreq, 20), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(gainValue, 0.0002), start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function noise(start, duration, gainValue, cutoff) {
    if (!ctx || !master || !noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  function critChord(start) {
    // Crisp 8-bit arpeggio: E6 → G#6 → B6 → E7 with a tiny sparkle noise tail.
    const notes = [1318.5, 1661.2, 1975.5, 2637.0];
    notes.forEach((freq, index) => {
      const at = start + index * 0.028;
      tone(at, 0.11 + index * 0.02, 0.15 - index * 0.02, 'square', freq, freq * 0.995);
      tone(at, 0.13, 0.07, 'triangle', freq * 0.5, freq * 0.5);
    });
    noise(start, 0.06, 0.08, 6200);
    noise(start + 0.05, 0.12, 0.03, 9000);
  }

  return {
    unlock() { ensure(); },
    knock(skin, crit = false) {
      const c = ensure();
      if (!c) return;
      const now = c.currentTime + 0.005;
      if (crit) {
        if (skin === 'fatfish') {
          tone(now, 0.12, 0.18, 'sine', 560, 180);
          noise(now + 0.02, 0.1, 0.06, 2600);
        } else {
          tone(now, 0.2, 0.3, 'sine', 190, 96);
          tone(now, 0.26, 0.16, 'triangle', 98, 62);
          noise(now, 0.05, 0.13, 980);
        }
        critChord(now + 0.015);
        return;
      }
      if (skin === 'fatfish') {
        tone(now, 0.075, 0.17, 'sine', 720, 250);
        tone(now + 0.035, 0.15, 0.14, 'triangle', 190, 88);
        noise(now + 0.02, 0.07, 0.035, 1300);
      } else {
        tone(now, 0.16, 0.28, 'sine', 195, 112);
        tone(now, 0.24, 0.14, 'triangle', 96, 68);
        noise(now, 0.035, 0.1, 680);
      }
    },
    close() {
      if (ctx) {
        try { ctx.close(); } catch { /* already closed */ }
      }
      ctx = null;
      master = null;
      noiseBuffer = null;
    }
  };
}

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const root = container.querySelector('.mod-cm-root');
  const hitBtn = root?.querySelector('[data-cm-hit]');
  if (!root || !hitBtn) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const indicators = [];
  const timers = new Set();
  const knocker = createKnocker();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const skinButtons = Array.from(root.querySelectorAll('[data-cm-skin-btn]'));
  const skinIndicator = initModeIndicator({
    container: root.querySelector('.mod-cm-skins'),
    indicator: root.querySelector('[data-cm-skin-indicator]'),
    buttons: skinButtons,
    signal
  });
  indicators.push(skinIndicator);

  const stealthBtn = root.querySelector('[data-cm-stealth]');
  const soundBtn = root.querySelector('[data-cm-sound]');
  const soundLabel = root.querySelector('[data-cm-sound-label]');
  const vibrateBtn = root.querySelector('[data-cm-vibrate]');
  const vibrateLabel = root.querySelector('[data-cm-vibrate-label]');
  const ripples = root.querySelector('[data-cm-ripples]');
  const popEl = root.querySelector('[data-cm-pop]');
  const critPopEl = root.querySelector('[data-cm-crit-pop]');
  const milestoneEl = root.querySelector('[data-cm-milestone]');
  const stage = root.querySelector('[data-cm-stage]');
  const figureWood = root.querySelector('.mod-cm-figure--woodfish');
  const figureFish = root.querySelector('.mod-cm-figure--fatfish');
  const fishTail = root.querySelector('.mod-cm-fish-tail');
  const mallet = root.querySelector('.mod-cm-mallet');
  const backFx = root.querySelector('[data-cm-particles]');
  const frontFx = root.querySelector('[data-cm-sparks]');
  const jetEl = root.querySelector('[data-cm-jet]');
  const rainbowEl = root.querySelector('[data-cm-rainbow]');
  const burstEl = root.querySelector('[data-cm-burst]');
  const comboBadge = root.querySelector('[data-cm-combo-badge]');
  const comboText = root.querySelector('[data-cm-combo-text]');
  const comboMeter = root.querySelector('[data-cm-combo-meter]');
  const hud = root.querySelector('[data-cm-hud]');
  const fortunePanel = root.querySelector('[data-cm-fortune]');
  const fortuneText = root.querySelector('[data-cm-fortune-text]');
  const stealthNote = root.querySelector('[data-cm-stealth-note]');
  const meritsEl = root.querySelector('[data-cm-merits]');
  const comboEl = root.querySelector('[data-cm-combo]');
  const bestEl = root.querySelector('[data-cm-best]');
  const statusEl = root.querySelector('[data-cm-status]');
  const drawBtn = root.querySelector('[data-cm-draw]');

  const state = loadState();
  let stealth = false;
  let combo = 0;
  let bestCombo = state.bestCombo;
  let lastHitAt = 0;
  let comboTimer = 0;
  let comboDeadline = 0;
  let comboFrozenRemaining = 0;
  let comboAnim = null;
  let lastFortuneText = '';
  let missStreak = 0;
  let scanning = false;
  let hitSeq = 0;
  let impactSeq = 0;
  let critClearTimer = 0;
  let milestoneTimer = 0;

  const pool = [];
  let poolCursor = 0;

  function later(fn, delay) {
    const timerId = window.setTimeout(() => {
      timers.delete(timerId);
      if (!signal.aborted) fn();
    }, delay);
    timers.add(timerId);
    return timerId;
  }

  function reduce() {
    return motionQuery.matches;
  }

  function resetIfNewDay() {
    const today = localDateKey();
    if (state.date !== today) {
      state.date = today;
      state.merits = 0;
      bestCombo = 0;
      state.bestCombo = 0;
      saveState(state);
    }
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function bump(node, from = 1.12) {
    if (reduce() || typeof node.animate !== 'function') return;
    node.getAnimations().forEach((animation) => animation.cancel());
    node.animate(
      [{ transform: `scale(${from})`, opacity: 0.7 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 180, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
    );
  }

  function updateHud() {
    meritsEl.textContent = String(state.merits);
    comboEl.textContent = `×${combo}`;
    bestEl.textContent = `×${bestCombo}`;
    comboText.textContent = combo > 0 ? `连击 ×${combo}` : '连击待机';
    comboBadge.classList.toggle('is-active', combo >= 2);
  }

  function applyStealth() {
    const wasStealth = root.dataset.stealth === 'true';
    root.dataset.stealth = String(stealth);
    stealthBtn.setAttribute('aria-pressed', String(stealth));
    hud.hidden = stealth;
    fortunePanel.hidden = stealth;
    stealthNote.hidden = !stealth;
    if (stealth) {
      if (popEl.textContent) popEl.textContent = '';
      if (critPopEl.textContent) critPopEl.textContent = '';
    }
    // Pausing combo decay in stealth keeps the user's built rhythm intact.
    if (stealth && !wasStealth) {
      if (comboTimer) {
        window.clearTimeout(comboTimer);
        comboTimer = 0;
      }
      if (combo > 0) {
        comboFrozenRemaining = Math.max(0, comboDeadline - performance.now());
        if (comboAnim) comboAnim.pause();
      }
    } else if (!stealth && wasStealth) {
      if (combo > 0 && comboFrozenRemaining > 0) {
        comboDeadline = performance.now() + comboFrozenRemaining;
        comboTimer = window.setTimeout(handleComboTimeout, comboFrozenRemaining);
        if (comboAnim) comboAnim.play();
      } else if (combo > 0) {
        resetCombo();
      }
    }
    setStatus(stealth ? '摸鱼模式已开启 · 只保留敲击动画，功德仍在后台累计' : '摸鱼模式已关闭 · 功德与签文恢复显示');
  }

  function applySkin(animate = false) {
    root.dataset.skin = state.skin;
    skinButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.cmSkinBtn === state.skin)));
    hitBtn.setAttribute('aria-label', state.skin === 'fatfish' ? '敲一下大肥鱼' : '敲一下木鱼');
    skinIndicator.move();
    if (animate && !reduce()) {
      const active = state.skin === 'fatfish' ? figureFish : figureWood;
      if (active && typeof active.animate === 'function') {
        active.animate(
          [
            { opacity: 0, transform: 'translateY(10px) scale(0.94)' },
            { opacity: 1, transform: 'translateY(0) scale(1)' }
          ],
          { duration: 220, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
    }
  }

  function applySound() {
    soundBtn.setAttribute('aria-pressed', String(state.sound));
    soundLabel.textContent = state.sound ? '音效 开' : '音效 关';
    soundBtn.title = state.sound ? '关闭敲击音效' : '开启敲击音效';
  }

  function applyVibrate() {
    vibrateBtn.setAttribute('aria-pressed', String(state.vibrate));
    vibrateLabel.textContent = state.vibrate ? '震动 开' : '震动 关';
    vibrateBtn.title = state.vibrate ? '关闭暴击震动' : '开启暴击震动';
  }

  function buzz(duration = 24) {
    if (!state.vibrate || reduce()) return;
    if (typeof navigator.vibrate !== 'function') return;
    // 没有真实用户激活时（例如测试脚本或自动播放）不调用震动，避免浏览器在控制台打 Blocked 日志。
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    try {
      navigator.vibrate(duration);
    } catch {
      /* Vibration is best-effort only. */
    }
  }

  /* ----------------------------- particle pool ---------------------------- */
  function createParticleSlot() {
    const el = document.createElement('span');
    el.className = 'mod-cm-particle';
    frontFx.append(el);
    const slot = { el, busy: false, anim: null, releaseTimer: 0 };
    pool.push(slot);
    return slot;
  }

  function resetSlot(slot) {
    slot.busy = false;
    slot.anim = null;
    if (slot.releaseTimer) {
      window.clearTimeout(slot.releaseTimer);
      timers.delete(slot.releaseTimer);
      slot.releaseTimer = 0;
    }
    slot.el.className = 'mod-cm-particle';
    slot.el.style.cssText = '';
  }

  function releaseSlot(slot) {
    if (!slot.busy) return;
    resetSlot(slot);
  }

  function acquireSlot() {
    let slot = pool.find((item) => !item.busy);
    if (!slot && pool.length < MAX_PARTICLES) slot = createParticleSlot();
    if (!slot) {
      // Pool is full: recycle the oldest cursor slot, never exceed MAX_PARTICLES.
      slot = pool[poolCursor % pool.length];
      poolCursor += 1;
      if (slot.anim) {
        try { slot.anim.cancel(); } catch { /* already finished */ }
      }
      resetSlot(slot);
    }
    return slot;
  }

  function spawnParticle(kind, x, y, keyframes, duration, size = 0) {
    if (reduce()) return;
    const slot = acquireSlot();
    slot.busy = true;
    slot.el.className = `mod-cm-particle mod-cm-particle--${kind}`;
    slot.el.style.left = `${x.toFixed(1)}px`;
    slot.el.style.top = `${y.toFixed(1)}px`;
    if (size > 0) slot.el.style.setProperty('--cm-size', `${size.toFixed(1)}px`);
    if (typeof slot.el.animate !== 'function') {
      slot.busy = false;
      slot.el.className = 'mod-cm-particle';
      return;
    }
    slot.anim = slot.el.animate(keyframes, { duration, easing: 'linear' });
    slot.anim.finished.then(() => {
      if (!signal.aborted) releaseSlot(slot);
    }).catch(() => {});
    slot.releaseTimer = later(() => releaseSlot(slot), duration + 80);
  }

  function spawnBurst(x, y, crit = false) {
    if (reduce()) return 0;
    const count = crit ? 20 : 9;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const distance = (crit ? 56 : 30) + Math.random() * (crit ? 66 : 36);
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance - (crit ? 18 : 10);
      const size = (crit ? 5 : 3.4) + Math.random() * (crit ? 6 : 4.2);
      const kind = i % 3 === 0 ? 'spark-cyan' : crit && i % 4 === 0 ? 'shard' : 'spark-gold';
      spawnParticle(kind, x, y, [
        { transform: 'translate(-50%, -50%) translate(0, 0) scale(0.35) rotate(0deg)', opacity: 1 },
        { transform: `translate(-50%, -50%) translate(${(dx * 0.58).toFixed(1)}px, ${(dy * 0.58).toFixed(1)}px) scale(${crit ? 1.25 : 1}) rotate(${Math.round(dx * 1.6)}deg)`, opacity: 0.96, offset: 0.52 },
        { transform: `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${(dy + 18).toFixed(1)}px) scale(0.35) rotate(${Math.round(dx * 3)}deg)`, opacity: 0 }
      ], crit ? 680 : 520, size);
    }
    return count;
  }

  function spawnFountain(crit = false) {
    if (reduce()) return { height: 0, width: 0, count: 0 };
    const stageRect = stage.getBoundingClientRect();
    const c = Math.min(combo, 30);
    let height = clamp(38 + c * 6.5, 38, FOUNTAIN.maxHeight);
    let width = clamp(18 + c * 4.2, 18, FOUNTAIN.maxWidth);
    let count = clamp(4 + Math.floor(c / 2), 4, FOUNTAIN.maxParticles);
    if (crit) {
      height = clamp(height + 24, 0, FOUNTAIN.maxHeight);
      width = clamp(width + 12, 0, FOUNTAIN.maxWidth);
      count = clamp(count + 6, 4, FOUNTAIN.maxParticles);
    }
    const originX = stageRect.width * 0.5;
    // 从鱼背 / 头顶上方喷出，前景粒子层显示；再按舞台顶部空间收住高度上限，避免水花飞出舞台。
    const originY = stageRect.height * 0.33;
    const maxLift = Math.max(18, originY - 10);
    for (let i = 0; i < count; i += 1) {
      const rand = Math.random();
      const rand2 = Math.random();
      const dx = (rand - 0.5) * width;
      const lift = Math.min(height, maxLift) * (0.55 + rand2 * 0.45);
      const size = crit && i % 5 === 0 ? 12 + rand2 * 8 : 4 + rand2 * 5;
      const kind = crit && i % 3 === 0 ? 'goldbubble' : i % 3 === 1 ? 'drop' : 'bubble';
      const frames = [
        { transform: `translate(-50%, -50%) translate(${(dx * 0.16).toFixed(1)}px, 0px) scale(0.35)`, opacity: 0.1 },
        { transform: `translate(-50%, -50%) translate(${(dx * 0.62).toFixed(1)}px, ${(-lift * 0.94).toFixed(1)}px) scale(1)`, opacity: 0.92, offset: 0.46 },
        { transform: `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${(-lift).toFixed(1)}px) scale(${crit ? 1.15 : 0.92})`, opacity: 0.72, offset: 0.68 },
        { transform: `translate(-50%, -50%) translate(${(dx * 1.12).toFixed(1)}px, ${(-lift * 0.36).toFixed(1)}px) scale(0.45)`, opacity: 0 }
      ];
      spawnParticle(kind, originX, originY, frames, crit ? 760 : 620, size);
    }
    if (crit && !reduce()) {
      // One extra golden column + tiny rainbow arc; both sit behind the figure.
      if (jetEl && typeof jetEl.animate === 'function') {
        jetEl.style.height = `${Math.min(height, FOUNTAIN.maxHeight)}px`;
        jetEl.getAnimations().forEach((a) => a.cancel());
        jetEl.animate([
          { transform: 'translate(-50%, -100%) scaleX(0.4) scaleY(0.1)', opacity: 0 },
          { transform: 'translate(-50%, -100%) scaleX(1) scaleY(1)', opacity: 0.92, offset: 0.38 },
          { transform: 'translate(-50%, -100%) scaleX(0.7) scaleY(0.72)', opacity: 0.5, offset: 0.7 },
          { transform: 'translate(-50%, -100%) scaleX(0.3) scaleY(0.1)', opacity: 0 }
        ], { duration: 640, easing: 'linear' });
      }
      if (rainbowEl && typeof rainbowEl.animate === 'function') {
        rainbowEl.getAnimations().forEach((a) => a.cancel());
        rainbowEl.animate([
          { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0 },
          { transform: 'translate(-50%, -50%) scale(0.95)', opacity: 0.75, offset: 0.4 },
          { transform: 'translate(-50%, -50%) scale(1.12)', opacity: 0 }
        ], { duration: 620, easing: 'linear' });
      }
    }
    return { height: Math.round(height), width: Math.round(width), count };
  }

  function spawnRipple(atX, atY, crit = false) {
    if (reduce()) return;
    const make = (size, delay) => {
      later(() => {
        if (reduce()) return;
        const ripple = document.createElement('span');
        ripple.className = `mod-cm-ripple${crit ? ' mod-cm-ripple--crit' : ''}`;
        ripple.style.left = `${atX}px`;
        ripple.style.top = `${atY}px`;
        ripple.style.width = `${size}px`;
        ripple.style.height = `${size}px`;
        ripple.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
        ripples.append(ripple);
        later(() => ripple.remove(), 720);
      }, delay);
    };
    make(crit ? 96 : 72, 0);
    if (crit) make(132, 70);
  }

  /* ------------------------------- combat FX ------------------------------ */
  function clearCritFx() {
    if (critClearTimer) {
      window.clearTimeout(critClearTimer);
      timers.delete(critClearTimer);
      critClearTimer = 0;
    }
    stage.classList.remove('is-crit');
    root.classList.remove('is-crit');
  }

  function triggerCritFx() {
    clearCritFx();
    stage.classList.add('is-crit');
    root.classList.add('is-crit');
    if (burstEl && typeof burstEl.animate === 'function' && !reduce()) {
      burstEl.getAnimations().forEach((a) => a.cancel());
      burstEl.animate([
        { transform: 'translate(-50%, -50%) scale(0.42) rotate(-10deg)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.04) rotate(0deg)', opacity: 0.95, offset: 0.34 },
        { transform: 'translate(-50%, -50%) scale(1.16) rotate(4deg)', opacity: 0.5, offset: 0.72 },
        { transform: 'translate(-50%, -50%) scale(1.26) rotate(6deg)', opacity: 0 }
      ], { duration: 660, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
    }
    critClearTimer = later(() => {
      critClearTimer = 0;
      stage.classList.remove('is-crit');
      root.classList.remove('is-crit');
    }, 640);
  }

  function showMilestone(comboValue) {
    if (milestoneEl.hidden) milestoneEl.hidden = false;
    milestoneEl.textContent = `连击 ×${comboValue} · 功德圆满`;
    if (milestoneTimer) {
      window.clearTimeout(milestoneTimer);
      timers.delete(milestoneTimer);
      milestoneTimer = 0;
    }
    if (!reduce() && typeof milestoneEl.animate === 'function') {
      milestoneEl.getAnimations().forEach((a) => a.cancel());
      milestoneEl.animate([
        { opacity: 0, transform: 'translate(-50%, 10px) scale(0.9)' },
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.28 },
        { opacity: 1, transform: 'translate(-50%, -2px) scale(1)', offset: 0.68 },
        { opacity: 0, transform: 'translate(-50%, -8px) scale(1.02)' }
      ], { duration: 980, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
    }
    milestoneTimer = later(() => {
      milestoneTimer = 0;
      milestoneEl.hidden = true;
      milestoneEl.textContent = '';
    }, 1000);
  }

  function strikeMallet(crit, fast) {
    if (!mallet || state.skin !== 'woodfish' || reduce() || typeof mallet.animate !== 'function') {
      return 0;
    }
    const stageRect = stage.getBoundingClientRect();
    const malletRect = mallet.getBoundingClientRect();
    const targetX = stageRect.left + stageRect.width * 0.58;
    const targetY = stageRect.top + stageRect.height * 0.43;
    const headX = malletRect.left + malletRect.width * 0.22;
    const headY = malletRect.top + malletRect.height * 0.46;
    const maxDx = stageRect.width * 0.46;
    const dx = clamp(targetX - headX, -maxDx, maxDx);
    const dy = clamp(targetY - headY, -stageRect.height * 0.5, stageRect.height * 0.55);
    const duration = crit ? 320 : fast ? 168 : 256;
    const contactOffset = fast ? 0.34 : crit ? 0.44 : 0.46;
    mallet.getAnimations().forEach((a) => a.cancel());
    mallet.animate([
      { transform: 'translate(0px, 0px) rotate(-18deg)', offset: 0 },
      { transform: `translate(${(dx * 0.16).toFixed(1)}px, ${(dy * 0.12 - 12).toFixed(1)}px) rotate(-34deg)`, offset: 0.2 },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${crit ? 12 : 9}deg)`, offset: contactOffset },
      { transform: `translate(${dx.toFixed(1)}px, ${(dy + 3).toFixed(1)}px) rotate(${crit ? 15 : 11}deg)`, offset: Math.min(0.76, contactOffset + 0.12) },
      { transform: `translate(${(dx * 0.22).toFixed(1)}px, ${(dy * 0.18 - 8).toFixed(1)}px) rotate(-20deg)`, offset: 0.84 },
      { transform: 'translate(0px, 0px) rotate(-18deg)', offset: 1 }
    ], { duration, easing: 'linear' });
    return Math.round(duration * contactOffset);
  }

  function impactWoodfish(crit) {
    const figure = figureWood;
    if (figure && typeof figure.animate === 'function' && !reduce()) {
      figure.getAnimations().forEach((a) => a.cancel());
      figure.animate([
        { transform: 'translateY(0) scale(1, 1)' },
        { transform: `translateY(${crit ? 8 : 5}px) scale(${crit ? 1.1 : 1.07}, ${crit ? 0.86 : 0.91})`, offset: 0.26 },
        { transform: 'translateY(-2px) scale(0.98, 1.03)', offset: 0.62 },
        { transform: 'translateY(0) scale(1, 1)' }
      ], { duration: crit ? 340 : 270, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
    }
  }

  function impactFish(crit) {
    const figure = figureFish;
    if (figure && typeof figure.animate === 'function' && !reduce()) {
      figure.getAnimations().forEach((a) => a.cancel());
      figure.animate([
        { transform: 'translateY(0) rotate(0deg) scale(1, 1)' },
        { transform: `translateY(${crit ? -10 : -6}px) rotate(${crit ? -2.5 : -1.6}deg) scale(${crit ? 1.06 : 1.03}, ${crit ? 0.95 : 0.97})`, offset: 0.36 },
        { transform: 'translateY(2px) rotate(1.4deg) scale(0.985, 1.02)', offset: 0.72 },
        { transform: 'translateY(0) rotate(0deg) scale(1, 1)' }
      ], { duration: crit ? 420 : 340, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
    }
    if (fishTail && typeof fishTail.animate === 'function' && !reduce()) {
      fishTail.getAnimations().forEach((a) => a.cancel());
      fishTail.animate([
        { transform: 'rotate(0deg)' },
        { transform: `rotate(${crit ? -12 : -8}deg)`, offset: 0.28 },
        { transform: `rotate(${crit ? 10 : 7}deg)`, offset: 0.64 },
        { transform: 'rotate(0deg)' }
      ], { duration: crit ? 400 : 320, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
    }
  }

  function flashJetForWood(crit) {
    if (!crit || !jetEl || typeof jetEl.animate !== 'function' || reduce()) return;
    jetEl.style.height = '116px';
    jetEl.style.left = '58%';
    jetEl.style.top = '42%';
    jetEl.getAnimations().forEach((a) => a.cancel());
    jetEl.animate([
      { transform: 'translate(-50%, -100%) scaleX(0.4) scaleY(0.1)', opacity: 0 },
      { transform: 'translate(-50%, -100%) scaleX(1) scaleY(1)', opacity: 0.8, offset: 0.35 },
      { transform: 'translate(-50%, -100%) scaleX(0.5) scaleY(0.2)', opacity: 0 }
    ], { duration: 520, easing: 'linear' });
    later(() => {
      jetEl.style.left = '';
      jetEl.style.top = '';
    }, 560);
  }

  function animateImpact(isCrit) {
    impactSeq += 1;
    stage.dataset.cmImpact = String(impactSeq);
    const stageRect = stage.getBoundingClientRect();
    if (state.skin === 'fatfish') {
      const fx = spawnFountain(isCrit);
      stage.dataset.cmFountainHeight = String(fx.height);
      stage.dataset.cmFountainWidth = String(fx.width);
      stage.dataset.cmFountainCount = String(fx.count);
      impactFish(isCrit);
      const originX = stageRect.width * 0.5;
      spawnRipple(originX, stageRect.height * 0.72, isCrit);
      if (isCrit) {
        spawnBurst(originX, stageRect.height * 0.34, true);
        triggerCritFx();
      }
    } else {
      const contactX = stageRect.width * 0.58;
      const contactY = stageRect.height * 0.43;
      impactWoodfish(isCrit);
      spawnRipple(contactX, contactY, isCrit);
      const burstCount = spawnBurst(contactX, contactY, isCrit);
      stage.dataset.cmFountainHeight = '0';
      stage.dataset.cmFountainWidth = '0';
      stage.dataset.cmFountainCount = String(burstCount);
      if (isCrit) {
        spawnBurst(contactX - 12, contactY + 6, true);
        flashJetForWood(true);
        triggerCritFx();
      }
    }
  }

  function animatePop(isCrit, gain) {
    if (stealth || reduce()) return;
    if (isCrit) {
      popEl.textContent = '';
      critPopEl.innerHTML = `<span class="mod-cm-crit-pop__tag">暴击 / CRITICAL MERIT</span><strong>功德暴击 +${gain}</strong>`;
      if (typeof critPopEl.animate === 'function') {
        critPopEl.getAnimations().forEach((a) => a.cancel());
        critPopEl.animate([
          { opacity: 0, transform: 'translate(-50%, 12px) scale(0.84)' },
          { opacity: 1, transform: 'translate(-50%, -8px) scale(1.08)', offset: 0.32 },
          { opacity: 1, transform: 'translate(-50%, -16px) scale(1)', offset: 0.68 },
          { opacity: 0, transform: 'translate(-50%, -42px) scale(1.02)' }
        ], { duration: 820, easing: 'linear' });
      }
      return;
    }
    critPopEl.textContent = '';
    popEl.textContent = combo >= 3 ? `功德 +${gain} · 连击 ×${combo}` : `功德 +${gain}`;
    if (typeof popEl.animate === 'function') {
      popEl.getAnimations().forEach((a) => a.cancel());
      popEl.animate([
        { opacity: 0, transform: 'translate(-50%, 8px) scale(0.9)' },
        { opacity: 1, transform: 'translate(-50%, -8px) scale(1.04)', offset: 0.34 },
        { opacity: 0, transform: 'translate(-50%, -36px) scale(1)' }
      ], { duration: 560, easing: 'linear' });
    }
  }

  /* ------------------------------- fortunes ------------------------------- */
  function pickFortune(milestone = false) {
    const source = milestone ? MILESTONE_FORTUNES : FORTUNES;
    let text = source[Math.floor(Math.random() * source.length)];
    if (source.length > 1 && text === lastFortuneText) {
      text = source[(source.indexOf(text) + 1 + Math.floor(Math.random() * (source.length - 1))) % source.length];
    }
    lastFortuneText = text;
    return text;
  }

  function revealFortune(text, milestone, auto) {
    fortuneText.textContent = text;
    fortunePanel.classList.remove('is-scanning', 'is-decoded');
    if (!reduce()) {
      fortunePanel.classList.add('is-decoded');
      if (typeof fortuneText.animate === 'function') {
        fortuneText.animate(
          [
            { opacity: 0, transform: 'translateY(6px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ],
          { duration: 240, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
      if (typeof fortunePanel.animate === 'function') {
        fortunePanel.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.008)', offset: 0.4 }, { transform: 'scale(1)' }],
          { duration: 260, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
      later(() => fortunePanel.classList.remove('is-decoded'), 300);
    }
    if (auto && milestone) {
      setStatus(`功德达到 ${state.merits} · 自动求到一支新签 · 功德圆满`);
    } else if (milestone) {
      setStatus(`连击 ×${combo} · 功德圆满 · 彩蛋签文已解锁`);
    } else if (auto) {
      setStatus(`功德达到 ${state.merits} · 自动求到一支新签`);
    } else {
      setStatus('已求一支新签 · 功德继续累计');
    }
  }

  function drawFortune(auto = false, milestone = false) {
    const text = pickFortune(milestone);
    if (!auto && !reduce()) {
      if (scanning) return;
      scanning = true;
      fortunePanel.classList.remove('is-decoded');
      fortunePanel.classList.add('is-scanning');
      setStatus('正在扫描签文数据…');
      if (state.sound) knocker.unlock();
      later(() => {
        scanning = false;
        revealFortune(text, milestone, false);
      }, 360);
      return;
    }
    revealFortune(text, milestone, auto);
    if (state.sound && !auto) knocker.unlock();
  }

  /* ----------------------------- combo / timer ---------------------------- */
  function stopComboMeter() {
    if (comboAnim) {
      try { comboAnim.cancel(); } catch { /* already cancelled */ }
      comboAnim = null;
    }
    comboMeter.style.transform = 'scaleX(0)';
  }

  function startComboMeter(remaining) {
    stopComboMeter();
    if (reduce() || stealth) return;
    if (typeof comboMeter.animate !== 'function') return;
    comboAnim = comboMeter.animate(
      [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }],
      { duration: Math.max(40, remaining), easing: 'linear', fill: 'forwards' }
    );
  }

  function handleComboTimeout() {
    comboTimer = 0;
    if (signal.aborted || stealth) return;
    resetCombo();
  }

  function resetCombo() {
    if (combo === 0) return;
    combo = 0;
    missStreak = 0;
    comboFrozenRemaining = 0;
    if (comboTimer) {
      window.clearTimeout(comboTimer);
      comboTimer = 0;
    }
    stopComboMeter();
    stage.dataset.cmFountainHeight = '0';
    stage.dataset.cmFountainWidth = '0';
    stage.dataset.cmFountainCount = '0';
    updateHud();
  }

  function scheduleComboDecay(remaining) {
    if (comboTimer) window.clearTimeout(comboTimer);
    comboTimer = window.setTimeout(handleComboTimeout, remaining);
    comboDeadline = performance.now() + remaining;
    comboFrozenRemaining = 0;
    startComboMeter(remaining);
  }

  function rollCrit() {
    if (combo < 2) return false;
    if (missStreak >= CRIT.pity) {
      missStreak = 0;
      return true;
    }
    if (Math.random() < CRIT.chance) {
      missStreak = 0;
      return true;
    }
    missStreak += 1;
    return false;
  }

  function hit() {
    resetIfNewDay();
    const now = performance.now();
    const gap = now - lastHitAt;
    const fast = lastHitAt > 0 && gap < 230;
    const newCombo = lastHitAt > 0 && gap <= COMBO_WINDOW ? combo + 1 : 1;
    if (newCombo === 1) missStreak = 0;
    const prevCombo = combo;
    combo = newCombo;
    lastHitAt = now;
    if (combo > bestCombo) bestCombo = combo;
    state.bestCombo = bestCombo;

    const isCrit = rollCrit();
    const rawGain = isCrit ? clamp(combo * CRIT.multiplier, 1, CRIT.maxGain) : 1;
    const prevMerits = state.merits;
    state.merits += rawGain;
    saveState(state);

    const crossedFortune = Math.floor(state.merits / FORTUNE_EVERY) > Math.floor(prevMerits / FORTUNE_EVERY);
    const milestone = MILESTONES.has(combo) && combo !== prevCombo;

    scheduleComboDecay(COMBO_WINDOW);
    updateHud();
    if (!stealth) {
      bump(meritsEl, isCrit ? 1.22 : 1.14);
      if (combo >= 2 && (isCrit || combo % 5 === 0)) bump(comboEl, isCrit ? 1.2 : 1.12);
    }

    stage.dataset.cmLastCrit = String(isCrit);
    stage.dataset.cmLastGain = String(rawGain);
    hitSeq += 1;

    const contactDelay = state.skin === 'woodfish' && !reduce()
      ? strikeMallet(isCrit, fast)
      : 0;

    const doImpact = () => {
      if (signal.aborted) return;
      animateImpact(isCrit);
      animatePop(isCrit, rawGain);
      if (isCrit) {
        buzz(24);
      }
    };
    if (contactDelay > 0) later(doImpact, contactDelay);
    else doImpact();

    if (state.sound) knocker.knock(state.skin, isCrit);
    if (milestone) showMilestone(combo);

    if (crossedFortune || milestone) {
      drawFortune(true, milestone);
    } else if (isCrit) {
      if (!stealth) setStatus(`功德暴击 +${rawGain} · 今日已敲 ${state.merits} 功德${combo >= 2 ? ` · 连击 ×${combo}` : ''}`);
    } else {
      setStatus(`功德 +1 · 今日已敲 ${state.merits} 下${combo >= 2 ? ` · 连击 ×${combo}` : ''}`);
    }
  }

  skinButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.cmSkinBtn === 'fatfish' ? 'fatfish' : 'woodfish';
      if (next === state.skin) return;
      state.skin = next;
      saveState(state);
      applySkin(true);
      if (state.sound) {
        knocker.unlock();
        knocker.knock(next);
      }
      setStatus(next === 'fatfish' ? '切换到大肥鱼 · 敲一下喷出水花' : '切换到木鱼 · 敲一下功德 +1');
    }, { signal });
  });

  stealthBtn.addEventListener('click', () => {
    stealth = !stealth;
    applyStealth();
  }, { signal });

  soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    saveState(state);
    applySound();
    if (state.sound) {
      knocker.unlock();
      knocker.knock(state.skin);
      setStatus('音效已开启');
    } else {
      setStatus('音效已关闭 · 仅保留静音敲击');
    }
  }, { signal });

  vibrateBtn.addEventListener('click', () => {
    state.vibrate = !state.vibrate;
    saveState(state);
    applyVibrate();
    if (state.vibrate) buzz(18);
    setStatus(state.vibrate ? '震动已开启 · 暴击时短促微震' : '震动已关闭 · 特效保留但不震动');
  }, { signal });

  drawBtn.addEventListener('click', () => {
    drawFortune(false);
    if (state.sound) knocker.knock(state.skin);
  }, { signal });

  hitBtn.addEventListener('click', hit, { signal });

  // Space / Enter anywhere on the page (outside form controls and buttons) also knocks.
  root.addEventListener('keydown', (event) => {
    if (event.key !== ' ' && event.code !== 'Space') return;
    if (event.repeat) return;
    const tag = event.target instanceof Element ? event.target.tagName : '';
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    event.preventDefault();
    hit();
  }, { signal });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (comboTimer) {
        window.clearTimeout(comboTimer);
        comboTimer = 0;
      }
      resetCombo();
    }
  }, { signal });

  applySkin(false);
  applySound();
  applyVibrate();
  applyStealth();
  updateHud();
  setStatus('准备就绪 · 敲一下试试');

  return () => {
    abort.abort();
    window.clearTimeout(comboTimer);
    if (critClearTimer) window.clearTimeout(critClearTimer);
    if (milestoneTimer) window.clearTimeout(milestoneTimer);
    timers.forEach((timerId) => window.clearTimeout(timerId));
    timers.clear();
    stopComboMeter();
    pool.forEach((slot) => {
      if (slot.anim) {
        try { slot.anim.cancel(); } catch { /* already finished */ }
      }
      slot.busy = false;
    });
    if (typeof root.getAnimations === 'function') {
      root.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    }
    knocker.close();
    indicators.forEach((item) => item?.destroy?.());
    container.replaceChildren();
  };
}
