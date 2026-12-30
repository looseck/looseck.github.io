/* --------------------------------------------------------------------------
   Mini tool: 哈希校验 (HASH_CHECK.EXE)
   SHA-256 for text or files with Web Crypto, fully in the browser.
   Nothing typed or picked here ever leaves the page.
   -------------------------------------------------------------------------- */

export const id = 'hash-check';

import { initModeIndicator } from '../../../shared/mode-indicator.js';

export const LARGE_FILE_BYTES = 128 * 1024 * 1024;

const TEMPLATE = `
  <div class="mod-hc-root">
    <div class="mod-hc-tabs" role="tablist" aria-label="输入类型">
      <span class="mod-hc-indicator" data-hc-indicator aria-hidden="true"></span>
      <button type="button" class="mod-hc-tab" id="mod-hc-tab-text" role="tab" data-hc-tab="text" aria-selected="true" aria-controls="mod-hc-panel-text">文本</button>
      <button type="button" class="mod-hc-tab" id="mod-hc-tab-file" role="tab" data-hc-tab="file" aria-selected="false" aria-controls="mod-hc-panel-file" tabindex="-1">文件</button>
    </div>

    <section class="mod-hc-panel" id="mod-hc-panel-text" role="tabpanel" aria-labelledby="mod-hc-tab-text" data-hc-panel="text">
      <label class="mod-hc-label" for="mod-hc-text">要计算 SHA-256 的文本</label>
      <textarea id="mod-hc-text" class="mod-hc-textarea" data-hc-text rows="5" placeholder="粘贴或输入任意文本，实时计算指纹…" spellcheck="false" autocomplete="off"></textarea>
      <p class="mod-hc-meta" data-hc-text-meta>0 字符 · 0 字节（UTF-8）</p>
    </section>

    <section class="mod-hc-panel" id="mod-hc-panel-file" role="tabpanel" aria-labelledby="mod-hc-tab-file" data-hc-panel="file" hidden>
      <label class="mod-hc-drop" data-hc-drop>
        <input type="file" class="mod-hc-file" data-hc-file aria-label="选择要计算哈希的文件">
        <span class="mod-hc-drop__icon" aria-hidden="true">⇪</span>
        <span class="mod-hc-drop__title">点击选择文件，或拖到此处</span>
        <span class="mod-hc-drop__hint">文件只在当前浏览器读取，不会上传；大文件需稍等片刻</span>
      </label>
      <p class="mod-hc-file-meta" data-hc-file-meta>尚未选择文件</p>
    </section>

    <div class="mod-hc-actions">
      <button type="button" class="mod-hc-btn mod-hc-btn--primary" data-hc-run>计算 SHA-256</button>
      <button type="button" class="mod-hc-btn" data-hc-clear>清空</button>
    </div>

    <section class="mod-hc-result" aria-live="polite">
      <div class="mod-hc-result__head">
        <span class="mod-hc-result__label">SHA-256</span>
        <span class="mod-hc-status" data-hc-status data-tone="idle">等待输入</span>
      </div>
      <code class="mod-hc-output" data-hc-output>—</code>
      <div class="mod-hc-result__actions">
        <button type="button" class="mod-hc-btn mod-hc-btn--small" data-hc-copy disabled>复制哈希</button>
      </div>
    </section>

    <section class="mod-hc-compare">
      <label class="mod-hc-label" for="mod-hc-expected">预期哈希比对（可选）</label>
      <textarea id="mod-hc-expected" class="mod-hc-expected" data-hc-expected rows="2" placeholder="粘贴对方给的 SHA-256，自动忽略空格、大小写与 sha256: 前缀" spellcheck="false" autocomplete="off"></textarea>
      <p class="mod-hc-compare-status" data-hc-compare data-tone="idle">填入预期哈希后会自动比对</p>
    </section>

    <p class="mod-hc-note">全程本地计算 · Web Crypto SHA-256 · 文本与文件不会上传</p>
  </div>
`;

export function normalizeHashInput(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^sha-?256\s*[:：]\s*/, '')
    .replace(/\s+/g, '');
}

export function compareHash(actual, expected) {
  const want = normalizeHashInput(expected);
  if (!want) return 'empty';
  const got = normalizeHashInput(actual);
  if (!got) return 'waiting';
  return got === want ? 'match' : 'mismatch';
}

export function utf8ByteLength(text) {
  return new TextEncoder().encode(String(text ?? '')).length;
}

export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '0 B';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10240 ? 1 : 0)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(value < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export async function sha256Hex(input) {
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) throw new Error('当前浏览器不支持 Web Crypto，无法计算 SHA-256');
  let data;
  if (typeof input === 'string') {
    data = new TextEncoder().encode(input);
  } else if (input instanceof ArrayBuffer || ArrayBuffer.isView(input)) {
    data = input;
  } else {
    throw new TypeError('sha256Hex 只接受字符串或二进制数据');
  }
  const digest = await subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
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
  const root = host.querySelector('.mod-hc-root');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  if (context.signal) {
    if (context.signal.aborted) abort.abort();
    else context.signal.addEventListener('abort', () => abort.abort(), { once: true, signal });
  }

  const tabs = Array.from(root.querySelectorAll('[data-hc-tab]'));
  const tabIndicator = initModeIndicator({
    container: root.querySelector('.mod-hc-tabs'),
    indicator: root.querySelector('[data-hc-indicator]'),
    buttons: tabs,
    signal,
    activeAttribute: 'aria-selected',
    activeValue: 'true'
  });
  const panels = Array.from(root.querySelectorAll('[data-hc-panel]'));
  const textInput = root.querySelector('[data-hc-text]');
  const textMeta = root.querySelector('[data-hc-text-meta]');
  const fileInput = root.querySelector('[data-hc-file]');
  const dropZone = root.querySelector('[data-hc-drop]');
  const fileMeta = root.querySelector('[data-hc-file-meta]');
  const runBtn = root.querySelector('[data-hc-run]');
  const clearBtn = root.querySelector('[data-hc-clear]');
  const statusEl = root.querySelector('[data-hc-status]');
  const outputEl = root.querySelector('[data-hc-output]');
  const copyBtn = root.querySelector('[data-hc-copy]');
  const expectedInput = root.querySelector('[data-hc-expected]');
  const compareEl = root.querySelector('[data-hc-compare]');

  let mode = 'text';
  let selectedFile = null;
  let currentHash = '';
  let runToken = 0;
  let debounceTimer = 0;

  function setStatus(text, tone = 'idle') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
  }

  function setOutput(hash) {
    currentHash = hash || '';
    outputEl.textContent = currentHash || '—';
    outputEl.dataset.empty = currentHash ? 'false' : 'true';
    copyBtn.disabled = !currentHash;
    copyBtn.textContent = '复制哈希';
    renderCompare();
  }

  function renderCompare() {
    const state = compareHash(currentHash, expectedInput.value);
    compareEl.dataset.tone = state;
    if (state === 'empty') {
      compareEl.textContent = '填入预期哈希后会自动比对';
    } else if (state === 'waiting') {
      compareEl.textContent = '已有预期哈希，等待计算结果…';
    } else if (state === 'match') {
      compareEl.textContent = '✓ 一致：两段 SHA-256 完全相同';
    } else {
      compareEl.textContent = '✗ 不一致：结果与预期哈希不同';
    }
  }

  function refreshTextMeta() {
    const value = textInput.value;
    textMeta.textContent = `${Array.from(value).length} 字符 · ${formatBytes(utf8ByteLength(value))}（UTF-8）`;
  }

  function setMode(next) {
    mode = next === 'file' ? 'file' : 'text';
    tabs.forEach((tab) => {
      const selected = tab.dataset.hcTab === mode;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.hcPanel !== mode;
    });
    tabIndicator.move();
    setOutput('');
    if (mode === 'text') {
      setStatus(textInput.value ? '输入后自动计算，或点「计算 SHA-256」' : '等待输入', 'idle');
    } else {
      setStatus(selectedFile ? `已选择 ${selectedFile.name}` : '等待选择文件', 'idle');
    }
  }

  function resetResult(message) {
    setOutput('');
    setStatus(message, 'idle');
  }

  async function runText() {
    const token = ++runToken;
    const value = textInput.value;
    refreshTextMeta();
    if (!value) {
      resetResult('等待输入');
      return;
    }
    setStatus('正在计算…', 'busy');
    copyBtn.disabled = true;
    try {
      const hash = await sha256Hex(value);
      if (token !== runToken || abort.signal.aborted) return;
      setOutput(hash);
      setStatus('计算完成 · 文本未离开本机', 'ok');
    } catch (error) {
      if (token !== runToken) return;
      setOutput('');
      setStatus(error && error.message ? error.message : '计算失败', 'error');
    }
  }

  async function runFile() {
    const token = ++runToken;
    if (!selectedFile) {
      resetResult('请先选择文件');
      return;
    }
    setStatus('正在读取并计算…', 'busy');
    copyBtn.disabled = true;
    try {
      const buffer = await selectedFile.arrayBuffer();
      if (token !== runToken || abort.signal.aborted) return;
      const hash = await sha256Hex(buffer);
      if (token !== runToken || abort.signal.aborted) return;
      setOutput(hash);
      setStatus('计算完成 · 文件未离开本机', 'ok');
    } catch (error) {
      if (token !== runToken) return;
      setOutput('');
      setStatus(error && error.message ? `读取失败：${error.message}` : '文件读取失败', 'error');
    }
  }

  function runCurrent() {
    window.clearTimeout(debounceTimer);
    if (mode === 'text') runText();
    else runFile();
  }

  function acceptFile(file) {
    if (!file) return;
    selectedFile = file;
    const large = file.size > LARGE_FILE_BYTES;
    fileMeta.textContent = `${file.name} · ${formatBytes(file.size)}${large ? ' · 文件较大，计算可能需要几秒并占用内存' : ''}`;
    fileMeta.dataset.tone = large ? 'warn' : 'ok';
    runFile();
  }

  function clearAll() {
    runToken += 1;
    window.clearTimeout(debounceTimer);
    if (mode === 'text') {
      textInput.value = '';
      refreshTextMeta();
      resetResult('已清空 · 等待输入');
    } else {
      selectedFile = null;
      fileInput.value = '';
      fileMeta.textContent = '尚未选择文件';
      delete fileMeta.dataset.tone;
      resetResult('已清空 · 等待选择文件');
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => setMode(tab.dataset.hcTab), { signal });
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      setMode(next.dataset.hcTab);
    }, { signal });
  });

  textInput.addEventListener('input', () => {
    refreshTextMeta();
    window.clearTimeout(debounceTimer);
    if (!textInput.value) {
      runToken += 1;
      resetResult('等待输入');
      return;
    }
    debounceTimer = window.setTimeout(() => { runText(); }, 240);
  }, { signal });

  fileInput.addEventListener('change', () => {
    acceptFile(fileInput.files && fileInput.files[0]);
  }, { signal });

  ['dragenter', 'dragover'].forEach((type) => {
    dropZone.addEventListener(type, (event) => {
      event.preventDefault();
      dropZone.classList.add('is-dragging');
    }, { signal });
  });
  ['dragleave', 'drop'].forEach((type) => {
    dropZone.addEventListener(type, (event) => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
    }, { signal });
  });
  dropZone.addEventListener('drop', (event) => {
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) return;
    try {
      fileInput.files = event.dataTransfer.files;
    } catch {}
    acceptFile(file);
  }, { signal });

  runBtn.addEventListener('click', runCurrent, { signal });
  clearBtn.addEventListener('click', clearAll, { signal });
  expectedInput.addEventListener('input', renderCompare, { signal });
  copyBtn.addEventListener('click', async () => {
    if (!currentHash) return;
    const ok = await copyText(currentHash);
    copyBtn.textContent = ok ? '已复制 ✓' : '复制失败';
    window.setTimeout(() => {
      if (!abort.signal.aborted) copyBtn.textContent = '复制哈希';
    }, 1400);
  }, { signal });

  refreshTextMeta();
  setMode('text');
  outputEl.dataset.empty = 'true';

  return () => {
    window.clearTimeout(debounceTimer);
    abort.abort();
    host.replaceChildren();
  };
}
