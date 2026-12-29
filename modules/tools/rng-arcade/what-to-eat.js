/* --------------------------------------------------------------------------
   Cabinet: 今天吃什么 (MEAL_SLOT.EXE)
   Three-reel slot machine that lands on one dish from the chosen category.
   Presets + optional custom menu, recent history avoidance, all local.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON } from '../../../shared/storage.js';
import {
  createTimers,
  prefersReducedMotion,
  pickOne,
  randomInt,
  pulseStatus,
  bindSegmented
} from './util.js';

export const id = 'what-to-eat';

const MENU_KEY = 'mod-rng-what-to-eat-menu-v1';
const RECENT_KEY = 'mod-rng-what-to-eat-recent-v1';
const PLATE_EMOJI = '🍽️';

const DISHES = Object.freeze([
  { name: '番茄炒蛋盖饭', emoji: '🍅', cat: '米饭' },
  { name: '黄焖鸡米饭', emoji: '🍗', cat: '米饭' },
  { name: '卤肉饭', emoji: '🍖', cat: '米饭' },
  { name: '咖喱牛肉饭', emoji: '🍛', cat: '米饭' },
  { name: '蛋炒饭', emoji: '🍚', cat: '米饭' },
  { name: '煲仔饭', emoji: '🥘', cat: '米饭' },
  { name: '海南鸡饭', emoji: '🍗', cat: '米饭' },
  { name: '兰州牛肉面', emoji: '🍜', cat: '面食' },
  { name: '重庆小面', emoji: '🌶️', cat: '面食' },
  { name: '炸酱面', emoji: '🍜', cat: '面食' },
  { name: '葱油拌面', emoji: '🧅', cat: '面食' },
  { name: '螺蛳粉', emoji: '🥢', cat: '面食' },
  { name: '馄饨', emoji: '🥟', cat: '面食' },
  { name: '猪肉白菜饺子', emoji: '🥟', cat: '面食' },
  { name: '桂林米粉', emoji: '🍲', cat: '面食' },
  { name: '麻辣烫', emoji: '🍲', cat: '快餐' },
  { name: '汉堡薯条', emoji: '🍔', cat: '快餐' },
  { name: '炸鸡', emoji: '🍗', cat: '快餐' },
  { name: '披萨', emoji: '🍕', cat: '快餐' },
  { name: '沙县小吃', emoji: '🥟', cat: '快餐' },
  { name: '烤肉饭', emoji: '🍖', cat: '快餐' },
  { name: '寿司拼盘', emoji: '🍣', cat: '快餐' },
  { name: '煎饼果子', emoji: '🌯', cat: '快餐' },
  { name: '肉夹馍', emoji: '🥙', cat: '快餐' },
  { name: '凯撒沙拉', emoji: '🥗', cat: '轻食' },
  { name: '鸡肉卷', emoji: '🌯', cat: '轻食' },
  { name: '三明治', emoji: '🥪', cat: '轻食' },
  { name: '牛肉粉', emoji: '🍜', cat: '轻食' },
  { name: '酸奶水果碗', emoji: '🍓', cat: '轻食' },
  { name: '清汤米线', emoji: '🍲', cat: '轻食' },
  { name: '烧烤串串', emoji: '🍢', cat: '夜宵' },
  { name: '小龙虾', emoji: '🦞', cat: '夜宵' },
  { name: '关东煮', emoji: '🍡', cat: '夜宵' },
  { name: '铁板鱿鱼', emoji: '🦑', cat: '夜宵' },
  { name: '炒河粉', emoji: '🍝', cat: '夜宵' },
  { name: '烤冷面', emoji: '🌭', cat: '夜宵' },
  { name: '臭豆腐', emoji: '🥠', cat: '夜宵' },
  { name: '泡面加蛋', emoji: '🍜', cat: '夜宵' }
]);

const CATEGORIES = Object.freeze(['全部', '米饭', '面食', '快餐', '轻食', '夜宵']);
const CUSTOM_CAT = '自定义';

const TEMPLATE = `
  <div class="mod-wte">
    <div class="mod-wte-chips" role="group" aria-label="菜品分类" data-cats></div>

    <div class="mod-wte-machine">
      <div class="mod-wte-reels" aria-hidden="true">
        <span class="mod-wte-reel mod-wte-reel--emoji" data-reel="0">🍚</span>
        <span class="mod-wte-reel mod-wte-reel--name" data-reel="1">？</span>
        <span class="mod-wte-reel mod-wte-reel--cat" data-reel="2">今天吃啥</span>
      </div>
      <p class="mod-wte-result" data-result role="status" aria-live="polite">选个分类，拉下拉杆开始摇</p>
      <div class="mod-wte-actions">
        <button type="button" class="mod-wte-btn mod-wte-btn--primary" data-spin>再摇一次</button>
        <button type="button" class="mod-wte-btn" data-copy disabled>复制结果</button>
      </div>
      <p class="mod-wte-pool" data-pool></p>
    </div>

    <div class="mod-wte-recent" data-recent hidden>
      <p class="mod-wte-recent__title">最近摇到</p>
      <ol class="mod-wte-recent__list" data-recent-list></ol>
    </div>

    <details class="mod-wte-menu">
      <summary class="mod-wte-menu__summary">自定义菜单</summary>
      <div class="mod-wte-menu__body">
        <div class="mod-wte-menu__form">
          <label class="mod-wte-sr-only" for="mod-wte-custom-input">添加自定义菜品</label>
          <input id="mod-wte-custom-input" class="mod-wte-input" type="text" maxlength="16" autocomplete="off" placeholder="写一道菜，比如：外婆的红烧肉" data-custom-input>
          <button type="button" class="mod-wte-btn mod-wte-btn--small" data-custom-add>加入菜单</button>
        </div>
        <p class="mod-wte-menu__hint" data-custom-hint>最多 30 道自定义菜，写足 2 个字。</p>
        <ul class="mod-wte-menu__list" data-custom-list></ul>
        <button type="button" class="mod-wte-link" data-custom-reset>清空自定义，恢复默认菜单</button>
      </div>
    </details>
  </div>
`;

function normalizeCustom(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  value.forEach((item) => {
    const name = typeof item === 'string' ? item.trim() : item && typeof item.name === 'string' ? item.name.trim() : '';
    if (!name || name.length > 16 || seen.has(name) || out.length >= 30) return;
    seen.add(name);
    out.push({ name, emoji: (item && typeof item.emoji === 'string' && item.emoji) || '🍴', cat: CUSTOM_CAT });
  });
  return out;
}

function normalizeRecent(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item.name === 'string').slice(0, 5);
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-wte');
  const catsEl = host.querySelector('[data-cats]');
  const reels = Array.from(host.querySelectorAll('[data-reel]'));
  const resultEl = host.querySelector('[data-result]');
  const poolEl = host.querySelector('[data-pool]');
  const spinBtn = host.querySelector('[data-spin]');
  const copyBtn = host.querySelector('[data-copy]');
  const recentEl = host.querySelector('[data-recent]');
  const recentList = host.querySelector('[data-recent-list]');
  const customInput = host.querySelector('[data-custom-input]');
  const customAdd = host.querySelector('[data-custom-add]');
  const customHint = host.querySelector('[data-custom-hint]');
  const customList = host.querySelector('[data-custom-list]');
  const customReset = host.querySelector('[data-custom-reset]');

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  let custom = normalizeCustom(readJSON(MENU_KEY, []));
  let recent = normalizeRecent(readJSON(RECENT_KEY, []));
  let activeCat = '全部';
  let spinning = false;
  let current = null;

  const allDishes = () => [...DISHES, ...custom];

  function poolFor(cat) {
    const all = allDishes();
    if (cat === '全部') return all;
    return all.filter((dish) => dish.cat === cat);
  }

  function describeDish(dish) {
    return `${dish.emoji} ${dish.name} · ${dish.cat}`;
  }

  /* ---------------- Rendering ---------------- */

  let catsIndicator = null;

  function syncCatButtons() {
    catsEl.querySelectorAll('.mod-wte-chip').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip.dataset.cat === activeCat));
    });
  }

  function renderCats() {
    const cats = [...CATEGORIES];
    if (custom.length) cats.push(CUSTOM_CAT);
    if (!cats.includes(activeCat)) activeCat = '全部';
    catsEl.replaceChildren();
    cats.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mod-wte-chip';
      btn.dataset.cat = cat;
      btn.textContent = cat;
      btn.setAttribute('aria-pressed', String(cat === activeCat));
      btn.addEventListener('click', () => {
        if (spinning || activeCat === cat) return;
        activeCat = cat;
        syncCatButtons();
        catsIndicator?.move(true);
        updatePool();
      }, { signal });
      catsEl.append(btn);
    });
    catsIndicator = bindSegmented(catsEl, Array.from(catsEl.querySelectorAll('.mod-wte-chip')), { signal });
    updatePool();
  }

  function updatePool() {
    const count = poolFor(activeCat).length;
    poolEl.textContent = activeCat === '全部' ? `菜单共 ${count} 道菜 · 抽中避开最近 3 次` : `「${activeCat}」共 ${count} 道菜 · 抽中避开最近 3 次`;
  }

  function renderRecent() {
    recentEl.hidden = recent.length === 0;
    recentList.replaceChildren();
    recent.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'mod-wte-recent__item';
      li.textContent = `${item.emoji || '🍽️'} ${item.name}`;
      recentList.append(li);
    });
  }

  function renderCustom() {
    customList.replaceChildren();
    if (!custom.length) {
      const li = document.createElement('li');
      li.className = 'mod-wte-menu__empty';
      li.textContent = '还没有自定义菜，默认菜单一样够摇。';
      customList.append(li);
    } else {
      custom.forEach((dish) => {
        const li = document.createElement('li');
        li.className = 'mod-wte-menu__row';
        const name = document.createElement('span');
        name.className = 'mod-wte-menu__name';
        name.textContent = `${dish.emoji} ${dish.name}`;
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'mod-wte-menu__del';
        del.textContent = '删除';
        del.setAttribute('aria-label', `删除 ${dish.name}`);
        del.addEventListener('click', () => {
          if (spinning) return;
          custom = custom.filter((entry) => entry.name !== dish.name);
          writeJSON(MENU_KEY, custom.map((entry) => entry.name));
          renderCats();
          renderCustom();
        }, { signal });
        li.append(name, del);
        customList.append(li);
      });
    }
    customReset.disabled = custom.length === 0;
  }

  /* ---------------- Spin ---------------- */

  function setReels(emoji, name, cat) {
    if (reels[0]) reels[0].textContent = emoji;
    if (reels[1]) reels[1].textContent = name;
    if (reels[2]) reels[2].textContent = cat;
  }

  function popReel(reel) {
    reel.classList.remove('is-landed');
    if (prefersReducedMotion()) return;
    void reel.offsetWidth;
    reel.classList.add('is-landed');
  }

  function finishSpin(dish, finalResult) {
    spinning = false;
    current = dish;
    root.classList.remove('is-spinning');
    spinBtn.disabled = false;
    setReels(dish.emoji, dish.name, dish.cat);
    reels.forEach(popReel);
    resultEl.textContent = `今天吃：${dish.name}`;
    resultEl.dataset.state = 'done';
    pulseStatus(resultEl);
    copyBtn.disabled = false;
    sound('dishWin');

    if (finalResult) {
      recent = [{ name: dish.name, emoji: dish.emoji, at: Date.now() }, ...recent.filter((item) => item.name !== dish.name)].slice(0, 5);
      writeJSON(RECENT_KEY, recent);
      renderRecent();
    }
  }

  function spin() {
    if (spinning) return;
    const pool = poolFor(activeCat);
    if (!pool.length) {
      resultEl.textContent = '这个分类里没有菜，换一个分类或者先加几道';
      resultEl.dataset.state = 'empty';
      return;
    }
    const recentNames = new Set(recent.slice(0, 3).map((item) => item.name));
    const avoidPool = pool.length > 3 ? pool.filter((dish) => !recentNames.has(dish.name)) : pool;
    const target = pickOne(avoidPool.length ? avoidPool : pool);

    timers.clearAll();
    spinning = true;
    root.classList.add('is-spinning');
    spinBtn.disabled = true;
    copyBtn.disabled = true;
    resultEl.dataset.state = 'rolling';
    resultEl.textContent = '老虎机转起来了……';

    if (prefersReducedMotion()) {
      finishSpin(target, true);
      return;
    }

    sound('lever');
    const rollEmojis = ['🍚', '🍜', '🍔', '🍕', '🥟', '🍗', '🍣', '🥗', '🍢', '🌯'];
    const rollNames = ['？', '？？', '？？？，等等', '快停', '就它了'];
    const stopAt = [520, 680, 840];

    reels.forEach((reel, index) => {
      reel.classList.remove('is-landed');
      reel.classList.add('is-rolling');
    });

    const tick = () => {
      if (!spinning) return;
      const fish = pickOne(pool);
      if (reels[0]) reels[0].textContent = pickOne(rollEmojis);
      if (reels[1]) reels[1].textContent = fish ? fish.name : pickOne(rollNames);
      if (reels[2]) reels[2].textContent = pickOne(allDishes()).cat;
      sound('tick', { pitch: 0.96 + randomInt(8) * 0.015 });
      timers.set(tick, 70 + randomInt(40));
    };
    tick();

    const land = [target.emoji, target.name, target.cat];
    stopAt.forEach((delay, index) => {
      timers.set(() => {
        if (!spinning) return;
        const reel = reels[index];
        if (!reel) return;
        reel.textContent = land[index];
        reel.classList.remove('is-rolling');
        popReel(reel);
        sound('reelStop', { pitch: [1.16, 1, 0.86][index] });
        if (index === stopAt.length - 1) finishSpin(target, true);
      }, delay);
    });
  }

  /* ---------------- Custom menu ---------------- */

  function addCustom() {
    if (spinning) return;
    const raw = customInput.value.trim().replace(/\s+/g, ' ');
    if (raw.length < 2) {
      customHint.textContent = '至少写 2 个字，比如「红烧肉」。';
      customHint.dataset.state = 'warn';
      customInput.focus();
      return;
    }
    if (raw.length > 16) {
      customHint.textContent = '菜名最多 16 个字。';
      customHint.dataset.state = 'warn';
      return;
    }
    const exists = allDishes().some((dish) => dish.name === raw);
    if (exists) {
      customHint.textContent = `「${raw}」已经在菜单里了。`;
      customHint.dataset.state = 'warn';
      return;
    }
    if (custom.length >= 30) {
      customHint.textContent = '自定义菜已经 30 道，先删几道再加。';
      customHint.dataset.state = 'warn';
      return;
    }
    custom = [...custom, { name: raw, emoji: '🍴', cat: CUSTOM_CAT }];
    writeJSON(MENU_KEY, custom.map((dish) => dish.name));
    customInput.value = '';
    customHint.textContent = `已加入「${raw}」，切到「自定义」分类就能摇到它。`;
    customHint.dataset.state = 'ok';
    renderCats();
    renderCustom();
  }

  /* ---------------- Events ---------------- */

  spinBtn.addEventListener('click', spin, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!current) return;
    const ok = await copyTextCompat(`今天吃：${current.name} ${current.emoji}`);
    if (ok) sound('copyOk');
    copyBtn.textContent = ok ? '已复制' : '复制失败';
    copyBtn.dataset.copied = String(ok);
    timers.set(() => {
      if (copyBtn.isConnected) {
        copyBtn.textContent = '复制结果';
        copyBtn.dataset.copied = 'false';
      }
    }, 1600);
  }, { signal });

  customAdd.addEventListener('click', addCustom, { signal });
  customInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addCustom();
    }
  }, { signal });
  customInput.addEventListener('input', () => {
    customHint.textContent = '最多 30 道自定义菜，写足 2 个字。';
    customHint.dataset.state = '';
  }, { signal });
  customReset.addEventListener('click', () => {
    if (spinning || !custom.length) return;
    custom = [];
    writeJSON(MENU_KEY, []);
    customHint.textContent = '已恢复默认菜单。';
    customHint.dataset.state = '';
    renderCats();
    renderCustom();
  }, { signal });

  /* ---------------- Init ---------------- */

  async function copyTextCompat(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }

  renderCats();
  renderRecent();
  renderCustom();
  resultEl.dataset.state = 'idle';

  return function cleanup() {
    timers.clearAll();
    spinning = false;
    abort.abort();
  };
}