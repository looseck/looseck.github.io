/* ==========================================================================
   Module: cyber-fishing — 霓虹钓手 / NEON_ANGLER.EXE
   --------------------------------------------------------------------------
   第 9 款游戏：赛博像素钓鱼。
   三阶段：长按蓄力抛竿 → 等口与咬钩窗口 → 张力条收线。
   3 钓点 / 24 条鱼 + 12 件电子垃圾 / 4 档鱼竿 / 36 格图鉴 / 潮汐 / 全套合成音效。
   全部素材由 Canvas 与 Web Audio 现场生成，零外部图片、音频、依赖包。
   ========================================================================== */

import { prefersReducedMotion } from '../../shared/dom.js';
import { readJSON, writeJSON } from '../../shared/storage.js';
import {
  SPOTS, SPOT_BY_ID, RODS, ROD_BY_ID, RARITY_META, FISH, JUNK,
  CODEX_TOTAL, FISH_BY_ID, JUNK_BY_ID,
  tideAt, chargeAt, castBand, BAND_META, BITE_BASE_MS,
  rollCatch, rollSize, waitDuration, biteWindow,
  createReel, stepReel, reelSafety, REEL,
  applyCatch, buyRod, normalizeState, defaultState, codexProgress,
  isSpotUnlocked, unlockedSpots, xpForLevel, MAX_LEVEL,
  formatKg, formatLen
} from './cyber-fishing-core.js';
import { createRenderer, VIEW_W, VIEW_H } from './cyber-fishing-render.js';
import { createFishingAudio } from './cyber-fishing-audio.js';

export const id = 'cyber-fishing';
export const title = '霓虹钓手';
export const status = 'available';
export const RECORDS_KEY = 'mod-cyber-fishing-records-v1';

const CAST_FLIGHT_MS = 420;
const RESULT_HOLD_MS = 900;
const NIBBLE_WINDOW = [0.28, 0.62];
const RARITY_RANK = { common: 0, rare: 1, epic: 2, legend: 3, exotic: 4, junk: -1 };

function html(strings, ...values) {
  return strings.reduce((out, chunk, index) => out + chunk + (index < values.length ? values[index] : ''), '');
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stars(rarity) {
  const meta = RARITY_META[rarity];
  if (!meta) return '';
  if (rarity === 'junk') return '<span class="mod-cf-star is-junk">♻</span>';
  return Array.from({ length: meta.stars }, () => '<span class="mod-cf-star">★</span>').join('');
}

export function mount(root, options = {}) {
  const reduced = prefersReducedMotion();
  const state = normalizeState(readJSON(RECORDS_KEY, defaultState()));

  let phase = 'ready';
  let phaseTime = 0;
  let charge = 0;
  let tideElapsed = 0;
  let tide = tideAt(0);
  let band = 'mid';
  let waitMs = 0;
  let nibbleAt = [];
  let biteTimer = 0;
  let reel = null;
  let catchInfo = null;
  let resultKind = '';
  let lowFpsRun = 0;
  let lastFrame = 0;
  let rafId = 0;
  let running = true;
  let destroyed = false;
  let pointerHolding = false;

  const dom = {};

  root.innerHTML = html`
    <div class="mod-cf">
      <div class="mod-cf-top">
        <div class="mod-cf-wallet">
          <span class="mod-cf-coins"><i>◎</i><b data-coins>0</b></span>
          <span class="mod-cf-level">Lv.<b data-level>1</b></span>
          <span class="mod-cf-xpbar" aria-hidden="true"><i data-xpfill style="width:0%"></i></span>
          <span class="mod-cf-xptext" data-xptext>0 / 40</span>
        </div>
        <div class="mod-cf-spots" role="group" aria-label="钓点">
          ${SPOTS.map((spot) => html`
            <button type="button" class="mod-cf-spot" data-spot="${spot.id}" aria-pressed="false">
              <b>${esc(spot.name)}</b><em>${esc(spot.depth)}</em>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="mod-cf-stage" data-stage tabindex="0" role="application"
           aria-label="钓场：长按蓄力抛竿，咬钩后点按提竿并按住收线">
        <canvas class="mod-cf-canvas"></canvas>
        <div class="mod-cf-hud">
          <span class="mod-cf-tide" data-tide>平潮</span>
          <span class="mod-cf-hint" data-hint>长按水面蓄力，松手抛竿</span>
        </div>
        <div class="mod-cf-charge" data-charge hidden>
          <i data-chargefill style="width:0%"></i>
          <span class="mod-cf-charge-band" data-chargeband></span>
        </div>
        <div class="mod-cf-bubble" data-bubble hidden>!</div>
        <div class="mod-cf-meters" data-meters hidden>
          <div class="mod-cf-meter is-progress"><span>收线</span><i data-progressfill style="width:0%"></i></div>
          <div class="mod-cf-meter is-tension"><span>张力</span><i data-tensionfill style="width:16%"></i></div>
        </div>
        <div class="mod-cf-result" data-result hidden></div>
      </div>

      <div class="mod-cf-panel">
        <div class="mod-cf-rods" role="group" aria-label="鱼竿">
          ${RODS.map((rod) => html`
            <button type="button" class="mod-cf-rod" data-rod="${rod.id}" aria-pressed="false">
              <b>${esc(rod.name)}</b>
              <em>${rod.price ? `◎ ${rod.price}` : '初始'}</em>
            </button>
          `).join('')}
        </div>
        <div class="mod-cf-tools">
          <button type="button" class="mod-cf-toggle" data-sound aria-pressed="true">音效</button>
          <button type="button" class="mod-cf-toggle" data-shake aria-pressed="true">震动</button>
          <button type="button" class="mod-cf-more" data-codex>图鉴 <b data-dexcount>0</b>/${CODEX_TOTAL}</button>
        </div>
      </div>

      <div class="mod-cf-sheet" data-sheet hidden>
        <div class="mod-cf-sheet-head">
          <div class="mod-cf-tabs" role="tablist">
            <button type="button" class="mod-cf-tab" data-tab="fish" role="tab" aria-selected="true">鱼</button>
            <button type="button" class="mod-cf-tab" data-tab="junk" role="tab" aria-selected="false">电子垃圾</button>
          </div>
          <button type="button" class="mod-cf-sheet-close" data-close aria-label="收起图鉴">✕</button>
        </div>
        <div class="mod-cf-dex" data-dex></div>
      </div>
    </div>
  `;

  dom.stage = root.querySelector('[data-stage]');
  dom.canvas = root.querySelector('canvas');
  const renderer = createRenderer(dom.canvas, { reduced });
  const audio = createFishingAudio({ enabled: state.soundOn });
  dom.coins = root.querySelector('[data-coins]');
  dom.level = root.querySelector('[data-level]');
  dom.xpfill = root.querySelector('[data-xpfill]');
  dom.xptext = root.querySelector('[data-xptext]');
  dom.tide = root.querySelector('[data-tide]');
  dom.hint = root.querySelector('[data-hint]');
  dom.charge = root.querySelector('[data-charge]');
  dom.chargefill = root.querySelector('[data-chargefill]');
  dom.chargeband = root.querySelector('[data-chargeband]');
  dom.bubble = root.querySelector('[data-bubble]');
  dom.meters = root.querySelector('[data-meters]');
  dom.progressfill = root.querySelector('[data-progressfill]');
  dom.tensionfill = root.querySelector('[data-tensionfill]');
  dom.result = root.querySelector('[data-result]');
  dom.sound = root.querySelector('[data-sound]');
  dom.shake = root.querySelector('[data-shake]');
  dom.codex = root.querySelector('[data-codex]');
  dom.dexcount = root.querySelector('[data-dexcount]');
  dom.sheet = root.querySelector('[data-sheet]');
  dom.dex = root.querySelector('[data-dex]');
  dom.dexTab = 'fish';

  const shell = root.querySelector('.mod-cf');
  const hooks = {};
  shell.__cyberFishing = hooks;
  root.__cyberFishing = hooks;

  /* ---------------------------------------------------------------- 存档 */
  let saveTimer = 0;
  function save(immediate = false) {
    if (saveTimer) window.clearTimeout(saveTimer);
    const write = () => writeJSON(RECORDS_KEY, state);
    if (immediate) write();
    else saveTimer = window.setTimeout(write, 240);
  }

  /* ------------------------------------------------------------------ UI */
  function refreshWallet() {
    dom.coins.textContent = String(state.coins);
    dom.level.textContent = String(state.level);
    const need = xpForLevel(state.level);
    const ratio = state.level >= MAX_LEVEL ? 1 : Math.min(1, state.xp / need);
    dom.xpfill.style.width = `${Math.round(ratio * 100)}%`;
    dom.xptext.textContent = state.level >= MAX_LEVEL ? 'MAX' : `${state.xp} / ${need}`;

    root.querySelectorAll('[data-spot]').forEach((button) => {
      const spot = SPOT_BY_ID[button.dataset.spot];
      const unlocked = isSpotUnlocked(spot.id, state.level);
      button.classList.toggle('is-locked', !unlocked);
      button.setAttribute('aria-pressed', String(spot.id === state.spot && unlocked));
      button.disabled = !unlocked;
      button.title = unlocked ? spot.blurb : `解锁需要 Lv.${spot.unlockLevel}`;
      const em = button.querySelector('em');
      if (em) em.textContent = unlocked ? spot.depth : `Lv.${spot.unlockLevel}`;
    });

    const currentIndex = RODS.findIndex((rod) => rod.id === state.rod);
    root.querySelectorAll('[data-rod]').forEach((button) => {
      const rod = ROD_BY_ID[button.dataset.rod];
      const index = RODS.findIndex((item) => item.id === rod.id);
      const owned = index <= currentIndex;
      button.classList.toggle('is-owned', owned);
      button.classList.toggle('is-active', rod.id === state.rod);
      button.classList.toggle("is-locked", !owned && state.coins < rod.price);
      button.setAttribute('aria-pressed', String(rod.id === state.rod));
      const em = button.querySelector('em');
      if (em) em.textContent = owned ? (rod.id === state.rod ? '使用中' : '已拥有') : `◎ ${rod.price}`;
      button.title = rod.blurb;
    });

    dom.sound.setAttribute('aria-pressed', String(state.soundOn));
    dom.shake.setAttribute('aria-pressed', String(state.shakeOn));
    const progress = codexProgress(state);
    dom.dexcount.textContent = String(progress.found);
  }

  function setHint(text) {
    if (dom.hint.textContent !== text) dom.hint.textContent = text;
  }

  function showResult(html_, kind) {
    resultKind = kind;
    dom.result.innerHTML = html_;
    dom.result.hidden = false;
    dom.result.className = `mod-cf-result is-${kind}`;
  }

  function hideResult() {
    resultKind = '';
    dom.result.hidden = true;
    dom.result.innerHTML = '';
  }

  /* -------------------------------------------------------------- 图鉴 */
  function renderDex(tab = dom.dexTab) {
    dom.dexTab = tab;
    root.querySelectorAll('[data-tab]').forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.tab === tab));
    });
    const list = tab === 'junk' ? JUNK : FISH;
    const items = list.map((entry) => {
      const record = state.dex[entry.id];
      const rarity = entry.rarity || 'junk';
      const meta = RARITY_META[rarity];
      const known = Boolean(record);
      return html`
        <div class="mod-cf-dexitem ${known ? 'is-known' : 'is-unknown'}">
          <div class="mod-cf-dexitem-top">
            <b>${known ? esc(entry.name) : '???'}</b>
            ${known ? `<span class="mod-cf-dexrarity" style="color:${meta.color}">${esc(meta.label)}</span>` : ''}
          </div>
          <p>${known ? esc(entry.blurb) : (tab === 'junk' ? '还没捞到，继续钓。' : '没见过的鱼，先钓上来再说。')}</p>
          ${known ? `<em>×${record.count} · 最大 ${formatKg(record.bestKg)}${record.bestLen ? ` / ${formatLen(record.bestLen)}` : ''}</em>` : ''}
        </div>
      `;
    }).join('');
    dom.dex.innerHTML = items;
  }

  function openSheet(open) {
    dom.sheet.hidden = !open;
    if (open) {
      renderDex(dom.dexTab);
      audio.play('ui');
    }
  }

  /* ------------------------------------------------------------ 状态机 */
  function enterReady(message) {
    phase = 'ready';
    phaseTime = 0;
    charge = 0;
    reel = null;
    catchInfo = null;
    pointerHolding = false;
    dom.charge.hidden = true;
    dom.bubble.hidden = true;
    dom.meters.hidden = true;
    setHint(message || '长按水面蓄力，松手抛竿');
    audio.stopReelTick();
    audio.setDanger(0);
    audio.stopCharge();
  }

  function startCharging() {
    if (phase !== 'ready') return;
    hideResult();
    phase = 'charging';
    phaseTime = 0;
    charge = 0;
    audio.play('charge');
    dom.charge.hidden = false;
    setHint('按住不放，力度在 0 → 1 → 0 之间往返');
  }

  function releaseCast() {
    if (phase !== 'charging') return;
    band = castBand(charge);
    audio.stopCharge();
    audio.play('cast', { far: band === 'far' });
    phase = 'casting';
    phaseTime = 0;
    dom.charge.hidden = true;
    dom.bubble.hidden = true;
    setHint(`${BAND_META[band].label} · 鱼线飞出去了`);
  }

  function enterWaiting() {
    phase = 'waiting';
    phaseTime = 0;
    waitMs = waitDuration({ band, tide: tide.id });
    nibbleAt = [];
    const attempts = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < attempts; i += 1) {
      const at = waitMs * (NIBBLE_WINDOW[0] + Math.random() * (NIBBLE_WINDOW[1] - NIBBLE_WINDOW[0]));
      nibbleAt.push(Math.round(at));
    }
    nibbleAt.sort((a, b) => a - b);
    audio.play('splash', { far: band === 'far' });
    renderer.emit('drop', { x: bobberX(), y: 104, count: band === 'far' ? 14 : 9, spread: 1 });
    renderer.emit('ripple', { x: bobberX(), y: 106, count: 3 });
    renderer.shake(band === 'far' ? 1.2 : 0.8, 80);
    setHint('盯着浮漂，真咬钩会冒「！」');
  }

  function enterBite() {
    phase = 'bite';
    phaseTime = 0;
    biteTimer = biteWindow(ROD_BY_ID[state.rod]);
    const rolled = rollCatch({ spotId: state.spot, band, tide: tide.id, rod: ROD_BY_ID[state.rod] });
    catchInfo = { ...rolled, size: rollSize(rolled.entry) };
    audio.play('bite');
    dom.bubble.hidden = false;
    renderer.emit('drop', { x: bobberX(), y: 104, count: 6, spread: 1.2 });
    renderer.shake(1, 45);
    setHint('点按提竿！');
  }

  function enterReeling() {
    if (phase !== 'bite') return;
    audio.play('hook');
    phase = 'reeling';
    phaseTime = 0;
    const fish = catchInfo.entry;
    reel = createReel(fish, ROD_BY_ID[state.rod]);
    dom.bubble.hidden = true;
    dom.meters.hidden = false;
    audio.startReelTick();
    setHint('按住收线，让钩子覆盖鱼');
  }

  function finishReel() {
    if (!reel || !catchInfo) return;
    audio.stopReelTick();
    audio.setDanger(0);
    const entry = catchInfo.entry;
    const rarity = catchInfo.rarity;
    const size = catchInfo.size;
    const applied = applyCatch(state, entry, rarity, size);
    Object.assign(state, applied.state);

    const meta = RARITY_META[rarity];
    const soundKey = rarity === 'exotic' ? 'catch-exotic' : `catch-${rarity}`;
    audio.play(soundKey);
    audio.play('coins');
    if (applied.first) audio.play('dex');
    if (applied.levelUps > 0) window.setTimeout(() => audio.play('upgrade'), 320);

    const colors = {
      common: ['#cfe6ff', '#5be7ff'],
      rare: ['#5be7ff', '#3ee6c4'],
      epic: ['#b08cff', '#ff7bd5'],
      legend: ['#ffd479', '#ff9f45'],
      exotic: ['#ff7bd5', '#ffd479'],
      junk: ['#8fa3b8', '#5be7ff']
    }[rarity] || ['#cfe6ff'];
    const particleCount = { common: 14, rare: 20, epic: 36, legend: 50, exotic: 60, junk: 10 }[rarity] || 12;
    renderer.emit('spark', { x: 180, y: 120, count: particleCount, color: colors, spread: rarity === 'exotic' ? 2 : 1.2 });
    if (rarity === 'legend' || rarity === 'exotic') renderer.emit('gold', { count: rarity === 'exotic' ? 20 : 12 });
    if (rarity === 'exotic') renderer.flash('#ff7bd5', 140);
    else if (rarity === 'legend') renderer.flash('#ffffff', 120);
    renderer.shake({ common: 2, rare: 2.5, epic: 3.5, legend: 5, exotic: 6, junk: 1.5 }[rarity] || 2,
      { common: 120, rare: 150, epic: 220, legend: 320, exotic: 400, junk: 90 }[rarity] || 120);

    const isJunk = rarity === 'junk';
    const tags = [];
    if (applied.first) tags.push('<span class="mod-cf-tag is-first">首次收录</span>');
    if (applied.record) tags.push('<span class="mod-cf-tag is-record">新纪录</span>');
    if (isJunk) tags.push('<span class="mod-cf-tag is-junk">电子垃圾</span>');
    if (applied.levelUps > 0) tags.push(`<span class="mod-cf-tag is-level">升到 Lv.${state.level}</span>`);

    showResult(html`
      <div class="mod-cf-result-top">
        <span class="mod-cf-result-rarity" style="color:${meta.color}">${esc(meta.label)} ${stars(rarity)}</span>
        ${tags.join('')}
      </div>
      <b class="mod-cf-result-name">${esc(entry.name)}</b>
      <p class="mod-cf-result-size">${isJunk ? '这玩意儿也钓上来了。' : `${formatKg(size.kg)} · ${formatLen(size.len)}`}</p>
      <div class="mod-cf-result-reward">
        <span>+${applied.coins} ◎</span><span>+${applied.xp} XP</span>
      </div>
      <div class="mod-cf-result-actions">
        <button type="button" data-again>再来一竿</button>
        <button type="button" data-close-result>收工</button>
      </div>
    `, applied.first ? 'first' : rarity);

    phase = 'result';
    phaseTime = 0;
    dom.meters.hidden = true;
    audio.stopReelTick();
    audio.setDanger(0);
    refreshWallet();
    save();
    setHint('点「再来一竿」继续，或者先歇会儿');
    save(true);
    root.dispatchEvent(new CustomEvent('cyber-fishing-catch', {
      bubbles: true,
      detail: { id: entry.id, name: entry.name, rarity, first: applied.first }
    }));
  }

  function failBite(reason) {
    audio.play(reason === 'break' ? 'break' : 'miss');
    if (reason === 'break') {
      renderer.emit('drop', { x: bobberX(), y: 104, count: 4, spread: 1.4 });
      renderer.shake(4, 240);
      renderer.dangerVignette();
    }
    showResult(html`
      <div class="mod-cf-result-top">
        <span class="mod-cf-result-rarity is-fail">${reason === 'break' ? '线断了' : reason === 'escape' ? '脱钩了' : '空竿'}</span>
      </div>
      <b class="mod-cf-result-name">${reason === 'break' ? '张力拉满，鱼线崩了' : reason === 'escape' ? '提竿慢了半拍' : '浮漂没动，鱼没咬'}</b>
      <p class="mod-cf-result-size">${reason === 'break' ? '下次松一松手，别一直硬拉。' : '再试一竿，近岸鱼口更密。'}</p>
      <div class="mod-cf-result-actions">
        <button type="button" data-again>再来一竿</button>
        <button type="button" data-close-result>收工</button>
      </div>
    `, 'fail');
    phase = 'result';
    phaseTime = 0;
    reel = null;
    catchInfo = null;
    dom.meters.hidden = true;
    audio.stopReelTick();
    audio.setDanger(0);
  }

  /* ---------------------------------------------------------- 画面数据 */
  const BAND_X = { near: 0, mid: 90, far: 176 };
  function bobberX() {
    return 96 + (BAND_X[band] ?? 90);
  }

  function bobberModel() {
    if (phase === 'ready') return null;
    const x = bobberX();
    if (phase === 'casting') {
      const t = Math.min(1, phaseTime / CAST_FLIGHT_MS);
      const ease = 1 - (1 - t) * (1 - t);
      return { x: 356 + (x - 356) * ease, y: 168 + (104 - 168) * ease - Math.sin(t * Math.PI) * 46 };
    }
    if (phase === 'waiting' || phase === 'bite') {
      const bob = reduced ? 0 : Math.sin(phaseTime * 0.005) * 1.5;
      return { x, y: 105 + bob + (phase === 'bite' ? 3 : 0), submerged: phase === 'bite' };
    }
    if (phase === 'reeling') {
      const t = reel ? Math.min(1, reel.progress) : 0;
      return { x: x + (300 - x) * t * 0.5, y: 104 + (reel ? reel.tension * 6 : 0), submerged: true };
    }
    return { x, y: 106 };
  }

  /* ------------------------------------------------------------ 主循环 */
  function update(dt) {
    tideElapsed += dt * 1000;
    tide = tideAt(tideElapsed);
    dom.tide.textContent = `${tide.name} ${Math.ceil(tide.remainMs / 1000)}s`;

    if (phase === 'charging') {
      phaseTime += dt * 1000;
      charge = chargeAt(phaseTime);
      dom.chargefill.style.width = `${Math.round(charge * 100)}%`;
      const bandNow = castBand(charge);
      dom.chargeband.textContent = BAND_META[bandNow].label;
      dom.chargeband.dataset.band = bandNow;
      audio.setCharge(charge);
    } else if (phase === 'casting') {
      phaseTime += dt * 1000;
      if (phaseTime >= CAST_FLIGHT_MS) enterWaiting();
    } else if (phase === 'waiting') {
      phaseTime += dt * 1000;
      if (nibbleAt.length && phaseTime >= nibbleAt[0]) {
        nibbleAt.shift();
        audio.play('nibble');
        renderer.emit('ripple', { x: bobberX(), y: 106, count: 1 });
        renderer.shake(0.5, 40);
      }
      if (phaseTime >= waitMs) enterBite();
    } else if (phase === 'bite') {
      phaseTime += dt * 1000;
      if (phaseTime >= biteTimer) {
        dom.bubble.hidden = true;
        failBite('escape');
      }
    } else if (phase === 'reeling' && reel) {
      phaseTime += dt * 1000;
      const result = stepReel(reel, dt, {
        holding: pointerHolding,
        fish: catchInfo.entry,
        rod: ROD_BY_ID[state.rod]
      });
      reel = result.state;
      result.events.forEach((event) => {
        if (event === 'dash') {
          audio.play('dash');
          renderer.emit('spark', { x: 60 + reel.fishPos * 250, y: 140, count: 10, color: ['#5be7ff', '#cfe6ff'] });
          renderer.shake(1.5, 70);
        } else if (event === 'danger') {
          renderer.dangerVignette();
        }
      });
      audio.setDanger(reel.tension);
      dom.progressfill.style.width = `${Math.round(reel.progress * 100)}%`;
      dom.tensionfill.style.width = `${Math.round(reel.tension * 100)}%`;
      dom.meters.classList.toggle('is-danger', reel.tension >= 0.75);
      if (reel.landed) finishReel();
      else if (reel.broke) failBite('break');
    } else if (phase === 'result') {
      phaseTime += dt * 1000;
    }
  }

  function frame(now) {
    if (!running || destroyed) return;
    const delta = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0.016;
    lastFrame = now;
    update(delta);

    // 低帧率降级
    if (delta > 1 / 45) lowFpsRun += delta;
    else lowFpsRun = Math.max(0, lowFpsRun - delta * 0.5);
    renderer.setLowFps(lowFpsRun > 2);

    renderer.step(delta, {
      phase,
      charge,
      band,
      tide,
      accent: (SPOT_BY_ID[state.spot] || SPOTS[0]).accent,
      rod: ROD_BY_ID[state.rod],
      bobber: bobberModel(),
      fish: catchInfo,
      reel,
      safety: catchInfo ? reelSafety(catchInfo.entry, ROD_BY_ID[state.rod]) : 0.22
    });
    rafId = window.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------ 事件 */
  function onPointerDown(event) {
    if (event.target.closest('button')) return;
    event.preventDefault();
    dom.stage.focus({ preventScroll: true });
    if (phase === 'ready') {
      startCharging();
    } else if (phase === 'charging') {
      // 已在蓄力（第二次按下不处理）
    } else if (phase === 'bite') {
      enterReeling();
      pointerHolding = true;
    } else if (phase === 'reeling') {
      pointerHolding = true;
    }
  }

  function onPointerUp(event) {
    if (phase === 'charging') {
      releaseCast();
      return;
    }
    if (phase === 'reeling') pointerHolding = false;
    void event;
  }

  function onKeyDown(event) {
    if (event.code === 'Space' || event.key === ' ') {
      event.preventDefault();
      if (phase === 'ready') startCharging();
      else if (phase === 'bite') {
        enterReeling();
        pointerHolding = true;
      } else if (phase === 'reeling') pointerHolding = true;
    }
    if (event.key === 'Escape') openSheet(false);
  }

  function onKeyUp(event) {
    if (event.code === 'Space' || event.key === ' ') {
      if (phase === 'charging') releaseCast();
      else if (phase === 'reeling') pointerHolding = false;
    }
  }

  function onSpotClick(event) {
    const button = event.target.closest('[data-spot]');
    if (!button || button.disabled) return;
    const spotId = button.dataset.spot;
    if (!isSpotUnlocked(spotId, state.level)) {
      setHint(`钓点需要 Lv.${SPOT_BY_ID[spotId].unlockLevel} 才开放，先多钓几竿`);
      return;
    }
    if (phase !== 'ready' && phase !== 'result') {
      setHint('先收线，别急着换钓点');
      return;
    }
    state.spot = spotId;
    audio.play('ui');
    renderer.resetParticles();
    refreshWallet();
    save(true);
    setHint(`已切到 ${SPOT_BY_ID[spotId].name}（${SPOT_BY_ID[spotId].depth}）`);
  }

  function onRodClick(event) {
    const button = event.target.closest('[data-rod]');
    if (!button) return;
    const rodId = button.dataset.rod;
    const rod = ROD_BY_ID[rodId];
    const index = RODS.findIndex((item) => item.id === rodId);
    const currentIndex = RODS.findIndex((item) => item.id === state.rod);
    if (index <= currentIndex) {
      state.rod = rodId;
      audio.play('ui');
      refreshWallet();
      save(true);
      setHint(`换上了 ${rod.name}：${rod.blurb}`);
      return;
    }
    const result = buyRod(state, rodId);
    if (result.ok) {
      Object.assign(state, result.state);
      audio.play('upgrade');
      renderer.emit('spark', { x: 200, y: 130, count: 20, color: ['#ffd479', '#ff7bd5'] });
      setHint(`买到 ${rod.name}，收线更稳了`);
      refreshWallet();
      save(true);
    } else if (result.reason === 'coins') {
      audio.play('miss');
      setHint(`金币不够，还差 ${rod.price - state.coins} ◎`);
    }
  }

  function onSoundToggle() {
    state.soundOn = !state.soundOn;
    audio.setEnabled(state.soundOn);
    if (state.soundOn) audio.play('ui');
    refreshWallet();
    save(true);
  }

  function onShakeToggle() {
    state.shakeOn = !state.shakeOn;
    renderer.setShakeEnabled(state.shakeOn);
    audio.play('ui');
    refreshWallet();
    save(true);
  }

  function onResultClick(event) {
    const again = event.target.closest('[data-again]');
    const close = event.target.closest('[data-close-result]');
    if (again) {
      audio.play('ui');
      hideResult();
      enterReady();
    } else if (close) {
      audio.play('ui');
      hideResult();
      enterReady();
    }
  }

  function onDexTab(event) {
    const button = event.target.closest('[data-tab]');
    if (!button) return;
    audio.play('ui');
    renderDex(button.dataset.tab);
  }

  function onCodexToggle(event) {
    if (event.target.closest('[data-close]')) {
      openSheet(false);
      return;
    }
    if (event.target.closest('[data-codex]')) {
      openSheet(dom.sheet.hidden);
      return;
    }
    if (event.target.closest('[data-tab]')) onDexTab(event);
  }

  const listeners = [];
  function on(target, type, handler, opts) {
    if (!target) return;
    target.addEventListener(type, handler, opts);
    listeners.push(() => target.removeEventListener(type, handler, opts));
  }

  on(dom.stage, 'pointerdown', onPointerDown);
  on(window, 'pointerup', onPointerUp);
  on(window, 'pointercancel', onPointerUp);
  on(dom.stage, 'keydown', onKeyDown);
  on(dom.stage, 'keyup', onKeyUp);
  on(dom.stage, 'contextmenu', (event) => event.preventDefault());
  on(root, 'click', (event) => {
    if (event.target.closest('[data-spot]')) onSpotClick(event);
    else if (event.target.closest('[data-rod]')) onRodClick(event);
    else if (event.target.closest('[data-sound]')) onSoundToggle();
    else if (event.target.closest('[data-shake]')) onShakeToggle();
    else if (event.target.closest('[data-result]')) onResultClick(event);
    else if (event.target.closest('[data-codex]') || event.target.closest('[data-sheet]')) onCodexToggle(event);
  });

  const onVisibility = () => {
    if (document.hidden) {
      audio.stopReelTick();
      audio.setDanger(0);
      pointerHolding = false;
    }
  };
  on(document, 'visibilitychange', onVisibility);

  /* ------------------------------------------------------------- 启动 */
  if (!SPOT_BY_ID[state.spot] || !isSpotUnlocked(state.spot, state.level)) {
    state.spot = unlockedSpots(state.level)[0]?.id || 'harbor';
  }
  refreshWallet();
  renderer.setShakeEnabled(state.shakeOn);
  enterReady();
  save(true);
  rafId = window.requestAnimationFrame(frame);

  const snapshot = () => ({
    module: id,
    phase,
    band,
    tide: tide.id,
    tideElapsed,
    soundOn: state.soundOn,
    shakeOn: state.shakeOn,
    coins: state.coins,
    level: state.level,
    xp: state.xp,
    rod: state.rod,
    spot: state.spot,
    dex: { ...state.dex },
    codex: codexProgress(state),
    reel: reel ? { progress: reel.progress, tension: reel.tension, fishPos: reel.fishPos, hookPos: reel.hookPos } : null,
    catch: catchInfo ? { id: catchInfo.entry.id, rarity: catchInfo.rarity, kg: catchInfo.size.kg } : null,
    audio: audio.state,
    view: renderer.state,
    viewport: { w: VIEW_W, h: VIEW_H, cssW: dom.canvas.clientWidth, cssH: dom.canvas.clientHeight },
    resultKind
  });

  Object.assign(hooks, {
    snapshot,
    getState: snapshot,
    tick(totalMs = 1000, stepMs = 16) {
      let left = Math.max(0, Number(totalMs) || 0);
      const step = Math.max(1, Number(stepMs) || 16);
      while (left > 0) {
        update(Math.min(step, left) / 1000);
        left -= step;
      }
      renderer.step(0.016, {
        phase, charge, band, tide,
        accent: (SPOT_BY_ID[state.spot] || SPOTS[0]).accent,
        rod: ROD_BY_ID[state.rod],
        bobber: bobberModel(),
        fish: catchInfo,
        reel,
        safety: catchInfo ? reelSafety(catchInfo.entry, ROD_BY_ID[state.rod]) : 0.22
      });
      return phase;
    },
    hold(value = true) {
      pointerHolding = Boolean(value);
      return pointerHolding;
    },
    forceBite() {
      if (phase !== 'waiting') return false;
      phaseTime = waitMs;
      return true;
    },
    forceCatch(rarity = 'common', fishId = null) {
      const entry = fishId ? (FISH_BY_ID[fishId] || JUNK_BY_ID[fishId]) : FISH.find((fish) => fish.rarity === rarity) || FISH[0];
      catchInfo = { kind: FISH_BY_ID[entry.id] ? 'fish' : 'junk', entry, rarity: entry.rarity || rarity, size: rollSize(entry) };
      phase = 'bite';
      phaseTime = 0;
      biteTimer = 100;
      enterReeling();
      return true;
    },
    setSpot(spotId) {
      if (!SPOT_BY_ID[spotId]) return false;
      state.spot = spotId;
      return true;
    },
    setCoins(value) {
      state.coins = Math.max(0, Math.floor(Number(value) || 0));
      refreshWallet();
      return state.coins;
    },
    setLevel(value) {
      state.level = Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(value) || 1)));
      refreshWallet();
      return state.level;
    },
    openCodex(open = true, tab = 'fish') {
      dom.dexTab = tab;
      openSheet(Boolean(open));
      return dom.dexTab;
    },
    reward(coins = 100, xp = 100) {
      state.coins += Math.max(0, Math.floor(coins));
      state.xp += Math.max(0, Math.floor(xp));
      refreshWallet();
      save(true);
      return { coins: state.coins, xp: state.xp };
    },
    info: {
      id, title, status, spots: SPOTS.length, fish: FISH.length, junk: JUNK.length,
      rods: RODS.length, codexTotal: CODEX_TOTAL, biteBaseMs: BITE_BASE_MS, reel: { ...REEL },
      rarityRank: { ...RARITY_RANK }
    }
  });

  function cleanup() {
    if (destroyed) return;
    destroyed = true;
    running = false;
    window.cancelAnimationFrame(rafId);
    if (saveTimer) window.clearTimeout(saveTimer);
    listeners.forEach((off) => off());
    listeners.length = 0;
    audio.destroy();
    renderer.resetParticles();
    save(true);
    delete root.__cyberFishing;
    delete shell.__cyberFishing;
  }

  return cleanup;
}
