/* --------------------------------------------------------------------------
   Mini tool: 文本对比器 (TEXT_DIFF.EXE)
   Line- and word-level diff computed locally with an LCS table.
   All user text is rendered with textContent, never innerHTML.
   -------------------------------------------------------------------------- */

export const id = 'text-diff';

import { initModeIndicator } from '../../../shared/mode-indicator.js';

export const MAX_DIFF_CHARS = 30000;
export const MAX_DIFF_LINES = 1000;
export const MAX_DIFF_TOKENS = 1500;

const TEMPLATE = `
  <div class="mod-td-root">
    <div class="mod-td-bar">
      <div class="mod-td-modes" role="group" aria-label="对比粒度">
        <span class="mod-td-indicator" data-td-indicator aria-hidden="true"></span>
        <button type="button" class="mod-td-mode" data-td-mode="line" aria-pressed="true">逐行</button>
        <button type="button" class="mod-td-mode" data-td-mode="word" aria-pressed="false">逐词</button>
      </div>
      <div class="mod-td-options">
        <label class="mod-td-check"><input type="checkbox" data-td-ignore-case><span>忽略大小写</span></label>
        <label class="mod-td-check"><input type="checkbox" data-td-ignore-space><span>忽略空白差异</span></label>
      </div>
    </div>

    <div class="mod-td-inputs">
      <label class="mod-td-field">
        <span class="mod-td-field__label">原文 A</span>
        <textarea class="mod-td-textarea" data-td-a rows="5" placeholder="粘贴原文…" spellcheck="false" autocomplete="off"></textarea>
      </label>
      <label class="mod-td-field">
        <span class="mod-td-field__label">修改后 B</span>
        <textarea class="mod-td-textarea" data-td-b rows="5" placeholder="粘贴修改后的文本…" spellcheck="false" autocomplete="off"></textarea>
      </label>
    </div>

    <div class="mod-td-actions">
      <button type="button" class="mod-td-btn mod-td-btn--primary" data-td-run>对比差异</button>
      <button type="button" class="mod-td-btn" data-td-swap>交换 A / B</button>
      <button type="button" class="mod-td-btn" data-td-clear>清空</button>
      <button type="button" class="mod-td-btn" data-td-copy disabled>复制差异</button>
    </div>

    <section class="mod-td-result" aria-live="polite">
      <div class="mod-td-result__head">
        <span class="mod-td-result__title" data-td-status>等待输入</span>
        <div class="mod-td-stats" data-td-stats hidden>
          <span class="mod-td-stat mod-td-stat--add" data-td-stat="ins">+0 新增</span>
          <span class="mod-td-stat mod-td-stat--del" data-td-stat="del">-0 删除</span>
          <span class="mod-td-stat mod-td-stat--eq" data-td-stat="eq">=0 相同</span>
        </div>
      </div>
      <div class="mod-td-output" data-td-output></div>
    </section>

    <p class="mod-td-note">逐行最多 1000 行 / 逐词最多 1500 词元 · 全部本地计算，文本不会上传</p>
  </div>
`;

export function splitLines(text) {
  const value = String(text ?? '').replace(/\r\n?/g, '\n');
  if (value === '') return [];
  return value.split('\n');
}

export function tokenizeWords(text) {
  return String(text ?? '').match(/\s+|[\u3400-\u9fff]|[A-Za-z0-9_]+|[^\s]/g) || [];
}

export function diffSequence(a, b, keyFn = (value) => value) {
  const n = a.length;
  const m = b.length;
  if (n === 0) return b.map((value) => ({ type: 'ins', value }));
  if (m === 0) return a.map((value) => ({ type: 'del', value }));

  const keysA = a.map(keyFn);
  const keysB = b.map(keyFn);
  const width = m + 1;
  const dp = new Uint16Array((n + 1) * width);

  for (let i = 1; i <= n; i += 1) {
    const row = i * width;
    const prev = (i - 1) * width;
    const keyA = keysA[i - 1];
    for (let j = 1; j <= m; j += 1) {
      if (keyA === keysB[j - 1]) {
        dp[row + j] = dp[prev + j - 1] + 1;
      } else {
        const left = dp[row + j - 1];
        const top = dp[prev + j];
        dp[row + j] = left >= top ? left : top;
      }
    }
  }

  const reversed = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (keysA[i - 1] === keysB[j - 1]) {
      reversed.push({ type: 'eq', value: a[i - 1] });
      i -= 1;
      j -= 1;
    } else if (dp[i * width + j - 1] >= dp[(i - 1) * width + j]) {
      reversed.push({ type: 'ins', value: b[j - 1] });
      j -= 1;
    } else {
      reversed.push({ type: 'del', value: a[i - 1] });
      i -= 1;
    }
  }
  while (j > 0) {
    reversed.push({ type: 'ins', value: b[j - 1] });
    j -= 1;
  }
  while (i > 0) {
    reversed.push({ type: 'del', value: a[i - 1] });
    i -= 1;
  }
  return reversed.reverse();
}

function lineKey(line, options) {
  let key = options.ignoreWhitespace ? line.replace(/[ \t\f\v]+/g, ' ').trim() : line;
  if (options.ignoreCase) key = key.toLowerCase();
  return key;
}

function prepareWords(text, options) {
  let value = String(text ?? '').replace(/\r\n?/g, '\n');
  if (options.ignoreWhitespace) value = value.replace(/[ \t\f\v]+/g, ' ').replace(/ *\n */g, '\n').trim();
  return tokenizeWords(value);
}

export function diffLines(oldText, newText, options = {}) {
  const opts = { ignoreCase: Boolean(options.ignoreCase), ignoreWhitespace: Boolean(options.ignoreWhitespace) };
  const a = splitLines(oldText);
  const b = splitLines(newText);
  if (a.length === 0 && b.length === 0) return [];
  return diffSequence(a, b, (line) => lineKey(line, opts));
}

export function diffWords(oldText, newText, options = {}) {
  const opts = { ignoreCase: Boolean(options.ignoreCase), ignoreWhitespace: Boolean(options.ignoreWhitespace) };
  const a = prepareWords(oldText, opts);
  const b = prepareWords(newText, opts);
  if (a.length === 0 && b.length === 0) return [];
  return diffSequence(a, b, (token) => (opts.ignoreCase && !/^\s+$/.test(token) ? token.toLowerCase() : token));
}

export function summarizeOps(ops) {
  const stats = { eq: 0, del: 0, ins: 0 };
  ops.forEach((op) => { if (stats[op.type] !== undefined) stats[op.type] += 1; });
  return stats;
}

export function validateDiffInput(mode, oldText, newText) {
  const a = String(oldText ?? '');
  const b = String(newText ?? '');
  if (a.length > MAX_DIFF_CHARS || b.length > MAX_DIFF_CHARS) {
    return `文本过长：单边最多 ${MAX_DIFF_CHARS} 个字符，请先截断后再对比`;
  }
  if (mode === 'line') {
    if (splitLines(a).length > MAX_DIFF_LINES || splitLines(b).length > MAX_DIFF_LINES) {
      return `行数过多：逐行对比单边最多 ${MAX_DIFF_LINES} 行，请先精简`;
    }
  } else if (tokenizeWords(a).length > MAX_DIFF_TOKENS || tokenizeWords(b).length > MAX_DIFF_TOKENS) {
    return `词元过多：逐词对比单边最多 ${MAX_DIFF_TOKENS} 个词元，可改用逐行模式`;
  }
  return null;
}

export function createDiffView(mode, ops) {
  const fragment = document.createDocumentFragment();
  if (mode === 'line') {
    let oldNo = 1;
    let newNo = 1;
    ops.forEach((op) => {
      const row = document.createElement('div');
      row.className = `mod-td-row mod-td-row--${op.type}`;
      row.dataset.kind = op.type;

      const sign = document.createElement('span');
      sign.className = 'mod-td-sign';
      sign.textContent = op.type === 'ins' ? '+' : op.type === 'del' ? '-' : ' ';
      sign.setAttribute('aria-hidden', 'true');

      const gutter = document.createElement('span');
      gutter.className = 'mod-td-gutter';
      const oldCell = document.createElement('span');
      const newCell = document.createElement('span');
      if (op.type === 'eq') {
        oldCell.textContent = String(oldNo);
        newCell.textContent = String(newNo);
        oldNo += 1;
        newNo += 1;
      } else if (op.type === 'del') {
        oldCell.textContent = String(oldNo);
        newCell.textContent = '';
        oldNo += 1;
      } else {
        oldCell.textContent = '';
        newCell.textContent = String(newNo);
        newNo += 1;
      }
      gutter.append(oldCell, newCell);

      const text = document.createElement('span');
      text.className = 'mod-td-text';
      text.textContent = op.value === '' ? ' ' : op.value;

      row.append(sign, gutter, text);
      fragment.append(row);
    });
  } else {
    const stream = document.createElement('div');
    stream.className = 'mod-td-word-stream';
    stream.dataset.kind = 'word';
    ops.forEach((op) => {
      const span = document.createElement('span');
      span.className = `mod-td-token mod-td-token--${op.type}`;
      span.dataset.kind = op.type;
      span.textContent = op.value;
      stream.append(span);
    });
    fragment.append(stream);
  }
  return fragment;
}

export function formatOpsAsText(mode, ops) {
  if (!ops.length) return '';
  if (mode === 'line') {
    return ops.map((op) => `${op.type === 'ins' ? '+' : op.type === 'del' ? '-' : ' '} ${op.value}`).join('\n');
  }
  return ops.map((op) => {
    if (op.type === 'ins') return `[+${op.value}]`;
    if (op.type === 'del') return `[-${op.value}]`;
    return op.value;
  }).join('');
}

async function copyText(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.append(helper);
    helper.select();
    const ok = document.execCommand('copy');
    helper.remove();
    return ok;
  } catch {
    return false;
  }
}

export function mount(host, context = {}) {
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-td-root');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  if (context.signal) {
    if (context.signal.aborted) abort.abort();
    else context.signal.addEventListener('abort', () => abort.abort(), { once: true, signal });
  }

  const modeButtons = Array.from(root.querySelectorAll('[data-td-mode]'));
  const modeIndicator = initModeIndicator({
    container: root.querySelector('.mod-td-modes'),
    indicator: root.querySelector('[data-td-indicator]'),
    buttons: modeButtons,
    signal
  });
  const ignoreCase = root.querySelector('[data-td-ignore-case]');
  const ignoreSpace = root.querySelector('[data-td-ignore-space]');
  const inputA = root.querySelector('[data-td-a]');
  const inputB = root.querySelector('[data-td-b]');
  const runBtn = root.querySelector('[data-td-run]');
  const swapBtn = root.querySelector('[data-td-swap]');
  const clearBtn = root.querySelector('[data-td-clear]');
  const copyBtn = root.querySelector('[data-td-copy]');
  const statusEl = root.querySelector('[data-td-status]');
  const statsWrap = root.querySelector('[data-td-stats]');
  const statEls = {
    ins: root.querySelector('[data-td-stat="ins"]'),
    del: root.querySelector('[data-td-stat="del"]'),
    eq: root.querySelector('[data-td-stat="eq"]')
  };
  const outputEl = root.querySelector('[data-td-output]');

  let mode = 'line';
  let lastOps = [];
  let debounceTimer = 0;

  function renderIdle(message, placeholder = '') {
    lastOps = [];
    copyBtn.disabled = true;
    statusEl.textContent = message;
    statusEl.dataset.tone = 'idle';
    statsWrap.hidden = true;
    outputEl.replaceChildren();
    if (placeholder) {
      const p = document.createElement('p');
      p.className = 'mod-td-empty';
      p.textContent = placeholder;
      outputEl.append(p);
    }
  }

  function compareNow() {
    window.clearTimeout(debounceTimer);
    const a = inputA.value;
    const b = inputB.value;
    if (!a && !b) {
      renderIdle('等待输入', '左右各粘贴一段文本，差异会逐行或逐词显示在这里。');
      return;
    }
    const problem = validateDiffInput(mode, a, b);
    if (problem) {
      renderIdle(problem, '可先精简文本，或切换到逐行 / 逐词模式再试。');
      statusEl.dataset.tone = 'warn';
      return;
    }
    const options = { ignoreCase: ignoreCase.checked, ignoreWhitespace: ignoreSpace.checked };
    const ops = mode === 'line' ? diffLines(a, b, options) : diffWords(a, b, options);
    lastOps = ops;
    const stats = summarizeOps(ops);
    statEls.ins.textContent = `+${stats.ins} 新增`;
    statEls.del.textContent = `-${stats.del} 删除`;
    statEls.eq.textContent = `=${stats.eq} 相同`;
    statsWrap.hidden = false;

    outputEl.replaceChildren(createDiffView(mode, ops));
    const changed = stats.ins + stats.del;
    if (changed === 0) {
      statusEl.textContent = '两段文本完全一致，没有差异';
      statusEl.dataset.tone = 'same';
    } else {
      statusEl.textContent = mode === 'line' ? `发现 ${stats.ins} 行新增、${stats.del} 行删除` : `发现 ${stats.ins} 个新增、${stats.del} 个删除词元`;
      statusEl.dataset.tone = 'diff';
    }
    copyBtn.disabled = !formatOpsAsText(mode, ops);
    copyBtn.textContent = '复制差异';
  }

  function scheduleCompare() {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => { if (!abort.signal.aborted) compareNow(); }, 260);
  }

  function setMode(next) {
    mode = next === 'word' ? 'word' : 'line';
    modeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.tdMode === mode)));
    root.dataset.mode = mode;
    modeIndicator.move();
    compareNow();
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.tdMode), { signal });
  });
  [ignoreCase, ignoreSpace].forEach((input) => input.addEventListener('change', compareNow, { signal }));
  [inputA, inputB].forEach((input) => input.addEventListener('input', scheduleCompare, { signal }));
  runBtn.addEventListener('click', compareNow, { signal });
  swapBtn.addEventListener('click', () => {
    const a = inputA.value;
    inputA.value = inputB.value;
    inputB.value = a;
    compareNow();
  }, { signal });
  clearBtn.addEventListener('click', () => {
    window.clearTimeout(debounceTimer);
    inputA.value = '';
    inputB.value = '';
    compareNow();
  }, { signal });
  copyBtn.addEventListener('click', async () => {
    const text = formatOpsAsText(mode, lastOps);
    if (!text) return;
    const ok = await copyText(text);
    copyBtn.textContent = ok ? '已复制 ✓' : '复制失败';
    window.setTimeout(() => {
      if (!abort.signal.aborted) copyBtn.textContent = '复制差异';
    }, 1400);
  }, { signal });

  renderIdle('等待输入', '左右各粘贴一段文本，差异会逐行或逐词显示在这里。');

  return () => {
    window.clearTimeout(debounceTimer);
    abort.abort();
    host.replaceChildren();
  };
}
