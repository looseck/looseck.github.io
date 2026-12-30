/* --------------------------------------------------------------------------
   Module: cyber-muyu (电子木鱼 / 功德舱)
   Local-only tapping toy: tap the wooden fish or the fat fish, stack today's
   merits and a short combo, and draw a fortune every 10 taps. State is stored
   on this device only; audio is synthesized on demand with Web Audio.
   -------------------------------------------------------------------------- */

import { initModeIndicator } from '../../shared/mode-indicator.js';
import { prefersReducedMotion } from '../../shared/dom.js';

export const id = 'cyber-muyu';
export const title = '电子木鱼';
export const status = 'available';

const STORE_KEY = 'mod-cyber-muyu-v1';
const COMBO_WINDOW = 900;
const FORTUNE_EVERY = 10;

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

const TEMPLATE = `
  <section class="mod-cm-root" data-skin="woodfish" data-stealth="false" aria-label="电子木鱼功德舱">
    <header class="mod-cm-head">
      <div class="mod-cm-head__copy">
        <p class="mod-cm-kicker">CYBER_MUYU // MERIT_TERMINAL</p>
        <p class="mod-cm-sub">电子木鱼 · 功德舱：敲木鱼或大肥鱼攒今日功德，每 10 下自动求一支赛博签。</p>
      </div>
      <div class="mod-cm-badges" aria-hidden="true">
        <span class="mod-cm-badge">LOCAL ONLY</span>
        <span class="mod-cm-badge">WEB AUDIO</span>
      </div>
    </header>

    <div class="mod-cm-shell">
      <div class="mod-cm-topbar">
        <div class="mod-cm-skins" role="group" aria-label="选择敲击对象">
          <span class="mod-cm-indicator" data-cm-skin-indicator aria-hidden="true"></span>
          <button type="button" class="mod-cm-skin" data-cm-skin-btn="woodfish" aria-pressed="true">木鱼</button>
          <button type="button" class="mod-cm-skin" data-cm-skin-btn="fatfish" aria-pressed="false">大肥鱼</button>
        </div>
        <div class="mod-cm-tools">
          <button type="button" class="mod-cm-toggle" data-cm-stealth aria-pressed="false">摸鱼模式</button>
          <button type="button" class="mod-cm-toggle mod-cm-toggle--sound" data-cm-sound aria-pressed="true">
            <span class="mod-cm-sound-dot" aria-hidden="true"></span>
            <span data-cm-sound-label>音效 开</span>
          </button>
        </div>
      </div>

      <div class="mod-cm-stage" data-cm-stage>
        <div class="mod-cm-aura" aria-hidden="true"></div>
        <button type="button" class="mod-cm-hit" data-cm-hit aria-label="敲一下木鱼">
          <span class="mod-cm-ripples" data-cm-ripples aria-hidden="true"></span>
          <span class="mod-cm-figure mod-cm-figure--woodfish" aria-hidden="true">
            <svg viewBox="0 0 260 200" fill="none">
              <ellipse cx="130" cy="166" rx="98" ry="16" fill="rgba(255,207,122,0.12)"/>
              <path d="M42 112c0-38 36-66 88-66s88 28 88 66c0 32-24 52-58 56-10 1-19-2-27-8-8 6-17 9-27 8-34-4-64-24-64-56Z" fill="#3b2a1c" stroke="#ffcf7a" stroke-width="5" stroke-linejoin="round"/>
              <path d="M92 76c22-10 48-10 70 0" stroke="#ffcf7a" stroke-width="4" stroke-linecap="round" opacity=".7"/>
              <path d="M106 119c13 12 35 12 48 0-6 21-42 21-48 0Z" fill="#0c111d" stroke="#ffcf7a" stroke-width="3.5" stroke-linejoin="round"/>
              <circle cx="70" cy="104" r="6" fill="#ffcf7a"/>
              <circle cx="190" cy="104" r="6" fill="#ffcf7a"/>
              <path d="M130 46c9-4 16-11 17-21 11 7 15 18 9 29" stroke="#ffcf7a" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
          <span class="mod-cm-figure mod-cm-figure--fatfish" aria-hidden="true">
            <svg viewBox="0 0 280 200" fill="none">
              <ellipse cx="140" cy="168" rx="108" ry="17" fill="rgba(125,255,212,0.12)"/>
              <path d="M32 108c14-40 52-64 94-64 35 0 63 14 80 42 12-14 28-24 49-28-3 21-10 37-24 49 12 9 21 19 28 33-23 2-42-2-59-14-21 19-49 28-84 28-47 0-80-19-84-46Z" fill="#122b3b" stroke="#7dffd4" stroke-width="5" stroke-linejoin="round"/>
              <circle cx="102" cy="89" r="8" fill="#7dffd4"/>
              <path d="M62 70c5-16 5-28 0-42M90 58c7-12 9-23 7-35" stroke="#7dffd4" stroke-width="5" stroke-linecap="round"/>
              <path d="M130 119c18-10 40-10 58 0" stroke="#7dffd4" stroke-width="4" stroke-linecap="round" opacity=".55"/>
              <circle cx="150" cy="100" r="5" fill="#ffcf7a" opacity=".9"/>
            </svg>
          </span>
          <span class="mod-cm-mallet" aria-hidden="true"><i></i></span>
          <span class="mod-cm-pop" data-cm-pop aria-hidden="true"></span>
        </button>
        <p class="mod-cm-hint">点击舞台或按空格敲击 · 今日功德自动保存在本机</p>
      </div>

      <div class="mod-cm-hud" data-cm-hud aria-live="polite">
        <div class="mod-cm-stat">
          <span>今日功德</span>
          <strong data-cm-merits>0</strong>
        </div>
        <div class="mod-cm-stat">
          <span>当前连击</span>
          <strong data-cm-combo>×0</strong>
        </div>
        <div class="mod-cm-stat">
          <span>最高连击</span>
          <strong data-cm-best>×0</strong>
        </div>
      </div>

      <section class="mod-cm-fortune" data-cm-fortune aria-live="polite">
        <div class="mod-cm-fortune__head">
          <span>今日签文 · 每 ${FORTUNE_EVERY} 功德自动求签</span>
          <button type="button" class="mod-cm-draw" data-cm-draw>求一签</button>
        </div>
        <p class="mod-cm-fortune__text" data-cm-fortune-text>先敲三下，签文正在路上…</p>
      </section>

      <p class="mod-cm-stealth-note" data-cm-stealth-note hidden>摸鱼模式已开启 · 数字与签文面板已隐藏，只保留敲击动画（仍会继续累计）。</p>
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
      sound: raw.sound !== false
    };
  } catch {
    return { date: today, merits: 0, bestCombo: 0, skin: 'woodfish', sound: true };
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      date: state.date,
      merits: state.merits,
      bestCombo: state.bestCombo,
      skin: state.skin,
      sound: state.sound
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

  return {
    unlock() { ensure(); },
    knock(skin) {
      const c = ensure();
      if (!c) return;
      const now = c.currentTime + 0.005;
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
  const hitLabel = hitBtn;
  const ripples = root.querySelector('[data-cm-ripples]');
  const popEl = root.querySelector('[data-cm-pop]');
  const stage = root.querySelector('[data-cm-stage]');
  const figureWood = root.querySelector('.mod-cm-figure--woodfish');
  const figureFish = root.querySelector('.mod-cm-figure--fatfish');
  const mallet = root.querySelector('.mod-cm-mallet');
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
  let lastFortuneIndex = -1;

  function later(fn, delay) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!signal.aborted) fn();
    }, delay);
    timers.add(id);
    return id;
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
    node.animate(
      [{ transform: `scale(${from})`, opacity: 0.7 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 180, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
    );
  }

  function updateHud() {
    meritsEl.textContent = String(state.merits);
    comboEl.textContent = `×${combo}`;
    bestEl.textContent = `×${bestCombo}`;
  }

  function applyStealth() {
    root.dataset.stealth = String(stealth);
    stealthBtn.setAttribute('aria-pressed', String(stealth));
    hud.hidden = stealth;
    fortunePanel.hidden = stealth;
    stealthNote.hidden = !stealth;
    if (stealth) popEl.textContent = '';
    setStatus(stealth ? '摸鱼模式已开启 · 只保留敲击动画，功德仍在后台累计' : '摸鱼模式已关闭 · 功德与签文恢复显示');
  }

  function applySkin(animate = false) {
    root.dataset.skin = state.skin;
    skinButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.cmSkinBtn === state.skin)));
    hitLabel.setAttribute('aria-label', state.skin === 'fatfish' ? '敲一下大肥鱼' : '敲一下木鱼');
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

  function spawnRipple() {
    if (reduce()) return;
    const ripple = document.createElement('span');
    ripple.className = 'mod-cm-ripple';
    const offset = (Math.random() - 0.5) * 46;
    ripple.style.setProperty('--cm-ripple-x', `${offset}px`);
    ripples.append(ripple);
    later(() => ripple.remove(), 680);
  }

  function animateHit() {
    if (reduce()) return;
    spawnRipple();
    if (typeof hitBtn.animate === 'function') {
      hitBtn.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(0.986)', offset: 0.32 },
          { transform: 'scale(1)' }
        ],
        { duration: 190, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
      );
    }
    const figure = state.skin === 'fatfish' ? figureFish : figureWood;
    if (figure && typeof figure.animate === 'function') {
      if (state.skin === 'fatfish') {
        figure.animate(
          [
            { transform: 'translateY(0) rotate(0deg) scale(1)' },
            { transform: 'translateY(-6px) rotate(-3deg) scale(1.06)', offset: 0.42 },
            { transform: 'translateY(2px) rotate(2deg) scale(0.98)', offset: 0.72 },
            { transform: 'translateY(0) rotate(0deg) scale(1)' }
          ],
          { duration: 360, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      } else {
        figure.animate(
          [
            { transform: 'translateY(0) scale(1)' },
            { transform: 'translateY(7px) scale(1.03, 0.96)', offset: 0.36 },
            { transform: 'translateY(-2px) scale(0.99, 1.02)', offset: 0.7 },
            { transform: 'translateY(0) scale(1)' }
          ],
          { duration: 260, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
    }
    if (state.skin === 'woodfish' && mallet && typeof mallet.animate === 'function') {
      mallet.animate(
        [
          { transform: 'rotate(-16deg) translate(0, 0)' },
          { transform: 'rotate(-46deg) translate(10px, 16px)', offset: 0.38 },
          { transform: 'rotate(-16deg) translate(0, 0)' }
        ],
        { duration: 230, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
      );
    }
  }

  function animatePop() {
    if (stealth || reduce()) return;
    popEl.textContent = combo >= 3 ? `连击 ×${combo}` : state.skin === 'fatfish' ? '鱼气 +1' : '功德 +1';
    if (typeof popEl.animate === 'function') {
      popEl.animate(
        [
          { opacity: 0, transform: 'translate(-50%, 8px) scale(0.9)' },
          { opacity: 1, transform: 'translate(-50%, -8px) scale(1.04)', offset: 0.34 },
          { opacity: 0, transform: 'translate(-50%, -36px) scale(1)' }
        ],
        { duration: 560, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
      );
    }
  }

  function drawFortune(auto = false) {
    let index = Math.floor(Math.random() * FORTUNES.length);
    if (FORTUNES.length > 1 && index === lastFortuneIndex) {
      index = (index + 1 + Math.floor(Math.random() * (FORTUNES.length - 1))) % FORTUNES.length;
    }
    lastFortuneIndex = index;
    fortuneText.textContent = FORTUNES[index];
    if (!reduce()) {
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
          [{ transform: 'scale(1)' }, { transform: 'scale(1.012)', offset: 0.4 }, { transform: 'scale(1)' }],
          { duration: 260, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
    }
    if (auto) {
      setStatus(`功德达到 ${state.merits} · 自动求到一支新签`);
    } else {
      setStatus('已求一支新签 · 功德继续累计');
    }
    if (state.sound && !auto) knocker.unlock();
  }

  function resetCombo() {
    if (combo === 0) return;
    combo = 0;
    updateHud();
  }

  function hit() {
    resetIfNewDay();
    const now = performance.now();
    combo = now - lastHitAt <= COMBO_WINDOW ? combo + 1 : 1;
    lastHitAt = now;
    if (combo > bestCombo) bestCombo = combo;
    state.bestCombo = bestCombo;
    state.merits += 1;
    saveState(state);

    window.clearTimeout(comboTimer);
    comboTimer = window.setTimeout(() => {
      comboTimer = 0;
      if (!signal.aborted) resetCombo();
    }, COMBO_WINDOW);

    updateHud();
    if (!stealth) {
      bump(meritsEl, 1.14);
      if (combo >= 2) bump(comboEl, 1.12);
    }
    animateHit();
    animatePop();
    if (state.sound) knocker.knock(state.skin);

    if (state.merits % FORTUNE_EVERY === 0) {
      drawFortune(true);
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
      setStatus(next === 'fatfish' ? '切换到大肥鱼 · 敲一下冒个泡' : '切换到木鱼 · 敲一下功德 +1');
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
      window.clearTimeout(comboTimer);
      comboTimer = 0;
      resetCombo();
    }
  }, { signal });

  applySkin(false);
  applySound();
  applyStealth();
  updateHud();

  return () => {
    abort.abort();
    window.clearTimeout(comboTimer);
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    knocker.close();
    indicators.forEach((item) => item?.destroy?.());
    container.replaceChildren();
  };
}
