/* --------------------------------------------------------------------------
   Cabinet: 黑暗料理 (DARK_KITCHEN.EXE)
   Modifier + method + ingredient slot machine with a joke danger rating.
   Three word banks are editable and persisted locally.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON } from '../../../shared/storage.js';
import { createTimers, prefersReducedMotion, pickOne, randomInt, copyText, pulseStatus } from './util.js';

export const id = 'dark-kitchen';

const BANKS_KEY = 'mod-rng-dark-kitchen-banks-v1';
const COOK_MS = 700;
const MIN_WORDS = 2;
const MAX_WORDS = 60;

const DEFAULT_BANKS = Object.freeze({
  mod: ['爆浆', '冰镇', '炭烤', '麻辣', '芥末', '芝士', '焦糖', '藤椒', '榴莲', '五香', '蜂蜜', '酸菜', '咖喱', '酒酿', '柠檬', '黑松露', '老干妈', '生椰', '椒盐', '酸奶'],
  method: ['油炸', '清蒸', '干锅', '凉拌', '刺身', '炭火慢烤', '高压锅焖', '铁板', '空气炸', '砂锅炖', '爆炒', '腌渍', '烟熏', '涮', '拔丝', '卤', '醉', '锡纸包'],
  ingredient: ['榴莲披萨', '月饼', '方便面', '西瓜', '皮蛋', '年糕', '鸡胸肉', '苦瓜', '螺蛳粉', '芒果', '嫩豆腐', '土豆丝', '三文鱼', '香蕉', '可乐鸡翅', '汤圆', '粉丝', '茄子', '藕片', '猪蹄', '牛油果', '折耳根', '香菜', '咸鸭蛋', '紫薯', '麻薯', '馒头', '牛蛙', '秋葵', '午餐肉']
});

const BANK_META = Object.freeze({
  mod: { label: '修饰词', unit: '个修饰词' },
  method: { label: '做法', unit: '个做法' },
  ingredient: { label: '食材', unit: '种食材' }
});

const COMMENTS = Object.freeze({
  1: ['闻着居然还行，属于黑暗料理界的温柔派。', '大概率能吃，顶多被家里人多看两眼。'],
  2: ['有点怪，但怪的幅度还在人类可接受范围内。', '第一口皱眉，第二口……好像也还行？'],
  3: ['建议先拍照发群里，让网友替你试试水。', '能吃，但吃完可能会沉默三分钟。'],
  4: ['厨房危险品，出锅前请先确认家里有健胃消食片。', '这组合让隔壁小孩连夜搬走了。'],
  5: ['黑暗料理天花板，建议直接申报非物质文化遗产。', '别问味道，问就是勇气可嘉，建议只做不吃。']
});

const TEMPLATE = `
  <div class="mod-dk">
    <div class="mod-dk-stage">
      <div class="mod-dk-belt" aria-hidden="true">
        <div class="mod-dk-slot" data-slot="mod"><em>修饰</em><strong data-word="mod">？</strong></div>
        <span class="mod-dk-op">+</span>
        <div class="mod-dk-slot" data-slot="method"><em>做法</em><strong data-word="method">？</strong></div>
        <span class="mod-dk-op">+</span>
        <div class="mod-dk-slot" data-slot="ingredient"><em>食材</em><strong data-word="ingredient">？</strong></div>
      </div>

      <p class="mod-dk-dish" data-dish role="status" aria-live="polite">三格还没对齐，点「开火」起锅</p>
      <div class="mod-dk-danger" data-danger hidden>
        <span class="mod-dk-danger__label">危险指数</span>
        <span class="mod-dk-stars" data-stars aria-hidden="true"></span>
        <span class="mod-dk-danger__value" data-danger-text></span>
      </div>
      <p class="mod-dk-comment" data-comment hidden></p>
    </div>

    <div class="mod-dk-actions">
      <button type="button" class="mod-dk-btn mod-dk-btn--primary" data-cook>开火</button>
      <button type="button" class="mod-dk-btn" data-copy disabled>复制菜名</button>
    </div>

    <details class="mod-dk-banks">
      <summary class="mod-dk-banks__summary">自定义词库</summary>
      <div class="mod-dk-banks__body">
        <div class="mod-dk-bank" data-bank-field="mod">
          <label class="mod-dk-bank__head" for="mod-dk-bank-mod"><span>修饰词</span><em data-bank-count="mod"></em></label>
          <textarea id="mod-dk-bank-mod" class="mod-dk-textarea" rows="3" spellcheck="false" data-bank="mod"></textarea>
        </div>
        <div class="mod-dk-bank" data-bank-field="method">
          <label class="mod-dk-bank__head" for="mod-dk-bank-method"><span>做法</span><em data-bank-count="method"></em></label>
          <textarea id="mod-dk-bank-method" class="mod-dk-textarea" rows="3" spellcheck="false" data-bank="method"></textarea>
        </div>
        <div class="mod-dk-bank" data-bank-field="ingredient">
          <label class="mod-dk-bank__head" for="mod-dk-bank-ingredient"><span>食材</span><em data-bank-count="ingredient"></em></label>
          <textarea id="mod-dk-bank-ingredient" class="mod-dk-textarea" rows="3" spellcheck="false" data-bank="ingredient"></textarea>
        </div>
        <p class="mod-dk-banks__hint" data-bank-hint>每行一个词，每类至少 ${MIN_WORDS} 个、最多 ${MAX_WORDS} 个；保存后立即生效。</p>
        <div class="mod-dk-banks__actions">
          <button type="button" class="mod-dk-btn mod-dk-btn--small mod-dk-btn--primary" data-bank-save>保存词库</button>
          <button type="button" class="mod-dk-btn mod-dk-btn--small" data-bank-reset>恢复默认</button>
        </div>
      </div>
    </details>
  </div>
`;

function cleanBank(value) {
  if (typeof value !== 'string') return [];
  const seen = new Set();
  const out = [];
  value
    .split(/\r?\n/)
    .forEach((line) => {
      const word = line.trim().replace(/\s+/g, ' ');
      if (!word || word.length > 12 || seen.has(word)) return;
      seen.add(word);
      out.push(word);
    });
  return out;
}

function normalizeBanks(raw) {
  const banks = {};
  if (!raw || typeof raw !== 'object') {
    Object.keys(DEFAULT_BANKS).forEach((key) => {
      banks[key] = [...DEFAULT_BANKS[key]];
    });
    return banks;
  }
  Object.keys(DEFAULT_BANKS).forEach((key) => {
    const list = cleanBank(Array.isArray(raw[key]) ? raw[key].join('\n') : raw[key]).slice(0, MAX_WORDS);
    banks[key] = list.length >= MIN_WORDS ? list : [...DEFAULT_BANKS[key]];
  });
  return banks;
}

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-dk');
  const wordEls = {
    mod: host.querySelector('[data-word="mod"]'),
    method: host.querySelector('[data-word="method"]'),
    ingredient: host.querySelector('[data-word="ingredient"]')
  };
  const slotEls = Array.from(host.querySelectorAll('[data-slot]'));
  const dishEl = host.querySelector('[data-dish]');
  const dangerEl = host.querySelector('[data-danger]');
  const starsEl = host.querySelector('[data-stars]');
  const dangerText = host.querySelector('[data-danger-text]');
  const commentEl = host.querySelector('[data-comment]');
  const cookBtn = host.querySelector('[data-cook]');
  const copyBtn = host.querySelector('[data-copy]');
  const bankAreas = {
    mod: host.querySelector('[data-bank="mod"]'),
    method: host.querySelector('[data-bank="method"]'),
    ingredient: host.querySelector('[data-bank="ingredient"]')
  };
  const bankCountEls = {
    mod: host.querySelector('[data-bank-count="mod"]'),
    method: host.querySelector('[data-bank-count="method"]'),
    ingredient: host.querySelector('[data-bank-count="ingredient"]')
  };
  const bankHint = host.querySelector('[data-bank-hint]');
  const bankSave = host.querySelector('[data-bank-save]');
  const bankReset = host.querySelector('[data-bank-reset]');

  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  let banks = normalizeBanks(readJSON(BANKS_KEY, null));
  let cooking = false;
  let current = null;

  function fillBankInputs() {
    Object.keys(BANK_META).forEach((key) => {
      bankAreas[key].value = banks[key].join('\n');
      updateCount(key);
    });
  }

  function updateCount(key) {
    const count = cleanBank(bankAreas[key].value).length;
    bankCountEls[key].textContent = `${count} ${BANK_META[key].unit}`;
    bankCountEls[key].dataset.state = count < MIN_WORDS || count > MAX_WORDS ? 'warn' : '';
  }

  function saveBanks() {
    if (cooking) return;
    const next = {};
    const errors = [];
    Object.keys(BANK_META).forEach((key) => {
      const list = cleanBank(bankAreas[key].value);
      if (list.length < MIN_WORDS) errors.push(`「${BANK_META[key].label}」至少要 ${MIN_WORDS} 个词`);
      else if (list.length > MAX_WORDS) errors.push(`「${BANK_META[key].label}」最多 ${MAX_WORDS} 个词，现在有 ${list.length} 个`);
      else if (list.some((word) => word.length > 12)) errors.push(`「${BANK_META[key].label}」里单个词最多 12 个字`);
      next[key] = list.slice(0, MAX_WORDS);
    });
    if (errors.length) {
      bankHint.textContent = errors.join('；');
      bankHint.dataset.state = 'warn';
      return;
    }
    banks = next;
    writeJSON(BANKS_KEY, banks);
    fillBankInputs();
    bankHint.textContent = '词库已保存，下一次开火就用新词。';
    bankHint.dataset.state = 'ok';
  }

  function resetBanks() {
    if (cooking) return;
    banks = normalizeBanks(null);
    writeJSON(BANKS_KEY, banks);
    fillBankInputs();
    bankHint.textContent = '已恢复默认词库。';
    bankHint.dataset.state = 'ok';
  }

  function starsFor(level) {
    return '★'.repeat(level) + '☆'.repeat(5 - level);
  }

  function finish(pick) {
    cooking = false;
    root.classList.remove('is-cooking');
    cookBtn.disabled = false;
    for (const key of Object.keys(wordEls)) {
      wordEls[key].textContent = pick[key];
    }
    const dish = `${pick.mod}${pick.method}${pick.ingredient}`;
    const level = 1 + randomInt(5);
    dishEl.textContent = `今日黑暗料理：${dish}`;
    dishEl.dataset.state = 'done';
    pulseStatus(dishEl);
    dangerEl.hidden = false;
    dangerEl.dataset.level = String(level);
    starsEl.textContent = starsFor(level);
    dangerText.textContent = `${level} / 5`;
    commentEl.hidden = false;
    commentEl.textContent = pickOne(COMMENTS[level]);
    slotEls.forEach((slot) => {
      slot.classList.remove('is-landed');
      if (prefersReducedMotion()) return;
      void slot.offsetWidth;
      slot.classList.add('is-landed');
    });
    current = { dish, level };
    copyBtn.disabled = false;
    copyBtn.textContent = '复制菜名';
    sound('kitchenDish', { level });
  }

  function cook() {
    if (cooking) return;
    timers.clearAll();
    const pick = {
      mod: pickOne(banks.mod),
      method: pickOne(banks.method),
      ingredient: pickOne(banks.ingredient)
    };

    if (prefersReducedMotion()) {
      finish(pick);
      return;
    }

    sound('kitchenStart');
    cooking = true;
    root.classList.add('is-cooking');
    cookBtn.disabled = true;
    copyBtn.disabled = true;
    dishEl.dataset.state = 'rolling';
    dishEl.textContent = '滋滋滋，三格正在疯狂对齐……';
    dangerEl.hidden = true;
    commentEl.hidden = true;
    slotEls.forEach((slot) => slot.classList.add('is-rolling'));

    const tick = () => {
      if (!cooking) return;
      wordEls.mod.textContent = pickOne(banks.mod);
      wordEls.method.textContent = pickOne(banks.method);
      wordEls.ingredient.textContent = pickOne(banks.ingredient);
      sound('tick', { pitch: 0.74 + randomInt(4) * 0.03 });
      timers.set(tick, 75);
    };
    tick();
    timers.set(() => {
      if (cooking) finish(pick);
    }, COOK_MS);
  }

  Object.keys(BANK_META).forEach((key) => {
    bankAreas[key].addEventListener('input', () => {
      updateCount(key);
      bankHint.textContent = '每行一个词，每类至少 2 个、最多 60 个；保存后立即生效。';
      bankHint.dataset.state = '';
    }, { signal });
  });
  bankSave.addEventListener('click', saveBanks, { signal });
  bankReset.addEventListener('click', resetBanks, { signal });
  cookBtn.addEventListener('click', cook, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!current) return;
    const ok = await copyText(`今日黑暗料理：${current.dish}（危险指数 ${current.level}/5）`);
    if (ok) sound('copyOk');
    copyBtn.textContent = ok ? '已复制' : '复制失败';
    timers.set(() => {
      if (copyBtn.isConnected) copyBtn.textContent = '复制菜名';
    }, 1600);
  }, { signal });

  fillBankInputs();
  dishEl.dataset.state = 'idle';

  return function cleanup() {
    timers.clearAll();
    cooking = false;
    abort.abort();
  };
}