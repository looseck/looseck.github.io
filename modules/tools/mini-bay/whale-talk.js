/* --------------------------------------------------------------------------
   Mini tool: 鲸语鲸言 (WHALE_TALK.EXE)
   A local-only playful codec. Four single-glyph "whale words" map to base-4
   digits; the first three and last glyphs of every ciphertext carry the word
   table implicitly, so decoding always uses the ciphertext's own token set
   and never depends on the currently selected setting. No network requests
   and no plaintext / ciphertext persistence — only the four words are stored.
   -------------------------------------------------------------------------- */
import { readJSON, writeJSON } from '../../../shared/storage.js';
import { MOTION } from '../../../shared/motion.js';
import { prefersReducedMotion } from '../../../shared/dom.js';

const TOKENS_KEY = 'mod-whale-talk-tokens-v1';
const DEFAULT_TOKENS = Object.freeze(['大', '肥', '鱼', '～']);

export { TOKENS_KEY, DEFAULT_TOKENS };

export class WhaleTalkError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'WhaleTalkError';
    this.code = code;
  }
}

const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.7"/><path d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8" stroke="currentColor" stroke-width="1.7"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.6 4.6L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TRASH_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12M10 10.5v5M14 10.5v5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const EDIT_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="15" cy="7" r="2" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="17" r="2" stroke="currentColor" stroke-width="1.7"/></svg>';
const ARROW_R_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ARROW_L_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 12H6M11 6.5 5.5 12 11 17.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* --------------------------------------------------------------------------
   Glyph helpers, validation and pure codec
   -------------------------------------------------------------------------- */

const segmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;

export function splitGraphemes(value) {
  const text = String(value ?? '');
  if (!text) return [];
  if (segmenter) return Array.from(segmenter.segment(text), (part) => part.segment);
  return Array.from(text);
}

function isInvalidGlyph(glyph) {
  if (!glyph) return true;
  if (glyph === '\u200D') return true;
  if (/^\s$/u.test(glyph)) return true;
  // Control / line-break / zero-width spacing / bidi marks. ZWJ stays allowed
  // inside combined emoji graphemes, which are treated as a single glyph.
  return /[\u0000-\u001F\u007F-\u009F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060\uFEFF]/u.test(glyph);
}

export function validateTokens(rawTokens) {
  if (!Array.isArray(rawTokens) || rawTokens.length !== 4) {
    return {
      ok: false,
      tokens: null,
      invalidIndexes: [0, 1, 2, 3],
      code: 'COUNT',
      message: '请填写 4 个密语词'
    };
  }

  const fields = rawTokens.map((item) => String(item ?? '').trim());
  const invalid = new Set();
  let firstError = '';
  const addError = (index, message) => {
    invalid.add(index);
    if (!firstError) firstError = message;
  };

  fields.forEach((token, index) => {
    if (!token) {
      addError(index, `第 ${index + 1} 个密语词不能为空`);
      return;
    }
    const glyphs = splitGraphemes(token);
    if (glyphs.length !== 1) {
      addError(index, `第 ${index + 1} 个密语词只能填 1 个字符或符号`);
      return;
    }
    if (isInvalidGlyph(glyphs[0])) {
      addError(index, `第 ${index + 1} 个密语词不能使用空白、换行或控制字符`);
    }
  });

  if (!invalid.size) {
    const seen = new Map();
    fields.forEach((token, index) => {
      if (seen.has(token)) {
        const first = seen.get(token);
        invalid.add(first);
        invalid.add(index);
        if (!firstError) firstError = `第 ${index + 1} 个密语词与第 ${first + 1} 个重复了，请换一个字符`;
      } else {
        seen.set(token, index);
      }
    });
  }

  if (invalid.size) {
    return {
      ok: false,
      tokens: null,
      invalidIndexes: Array.from(invalid).sort((a, b) => a - b),
      code: 'INVALID',
      message: firstError
    };
  }

  return { ok: true, tokens: fields, invalidIndexes: [], code: '', message: '' };
}

export function isDefaultTokens(tokens) {
  return Array.isArray(tokens)
    && tokens.length === DEFAULT_TOKENS.length
    && tokens.every((token, index) => token === DEFAULT_TOKENS[index]);
}

export function loadTokens() {
  const stored = readJSON(TOKENS_KEY, null);
  if (!Array.isArray(stored)) return [...DEFAULT_TOKENS];
  const result = validateTokens(stored);
  return result.ok ? result.tokens : [...DEFAULT_TOKENS];
}

export function saveTokens(tokens) {
  const result = validateTokens(tokens);
  if (!result.ok) return false;
  return writeJSON(TOKENS_KEY, result.tokens);
}

export function normalizeCipherInput(value) {
  return String(value ?? '').replace(/[\s\u200B\uFEFF]/gu, '');
}

export function countPlainChars(value) {
  const text = String(value ?? '').trim();
  return text ? splitGraphemes(text).length : 0;
}

export function countCipherTokens(value) {
  const text = normalizeCipherInput(value);
  return text ? splitGraphemes(text).length : 0;
}

function textToHex(text) {
  let hex = '';
  for (let i = 0; i < text.length; i += 1) {
    hex += text.charCodeAt(i).toString(16).padStart(4, '0');
  }
  return hex;
}

function digitsToHex(digits, totalNibbles) {
  let hex = '';
  for (let i = 0; i < totalNibbles; i += 1) {
    let value = digits[i * 2] * 4 + digits[i * 2 + 1] - (i % 16);
    if (value < 0) value += 16;
    hex += value.toString(16);
  }
  return hex;
}

function hasUnpairedSurrogate(text) {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= 0xDC00 && next <= 0xDFFF)) return true;
      i += 1;
    } else if (code >= 0xDC00 && code <= 0xDFFF) {
      return true;
    }
  }
  return false;
}

export function encodeText(text, tokens = DEFAULT_TOKENS) {
  const check = validateTokens(tokens);
  if (!check.ok) throw new WhaleTalkError('BAD_TOKENS', '密语词设置无效');
  const list = check.tokens;
  const source = String(text ?? '').trim();
  if (!source) throw new WhaleTalkError('EMPTY_PLAIN', '请先输入要编码的明文');

  const hex = textToHex(source);
  let payload = '';
  for (let i = 0; i < hex.length; i += 1) {
    let value = parseInt(hex[i], 16) + (i % 16);
    if (value >= 16) value -= 16;
    payload += list[Math.floor(value / 4)] + list[value % 4];
  }
  // Implicit word table: [w4, w2, w1] + payload + [w3].
  return list[3] + list[1] + list[0] + payload + list[2];
}

export function decodeText(ciphertext) {
  const normalized = normalizeCipherInput(ciphertext);
  if (!normalized) throw new WhaleTalkError('EMPTY_CIPHER', '请先粘贴要解码的鲸语密文');

  const glyphs = splitGraphemes(normalized);
  if (glyphs.length < 12) {
    throw new WhaleTalkError('BAD_FORMAT', '密文格式不正确，请检查是否完整复制');
  }

  const tokens = [glyphs[2], glyphs[1], glyphs[glyphs.length - 1], glyphs[0]];
  if (new Set(tokens).size !== 4 || tokens.some(isInvalidGlyph)) {
    throw new WhaleTalkError('BAD_FORMAT', '密文格式不正确，请检查是否完整复制');
  }

  const body = glyphs.slice(3, -1);
  if (body.length < 8 || body.length % 8 !== 0) {
    throw new WhaleTalkError('BAD_FORMAT', '密文格式不正确，请检查是否完整复制');
  }

  const tokenIndex = new Map(tokens.map((token, index) => [token, index]));
  const digits = [];
  for (let i = 0; i < body.length; i += 2) {
    const high = tokenIndex.get(body[i]);
    const low = tokenIndex.get(body[i + 1]);
    if (high === undefined || low === undefined) {
      throw new WhaleTalkError('BAD_FORMAT', '密文格式不正确，请检查是否完整复制');
    }
    digits.push(high, low);
  }

  const hex = digitsToHex(digits, body.length / 2);
  let decoded = '';
  for (let i = 0; i < hex.length; i += 4) {
    decoded += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
  }
  if (hasUnpairedSurrogate(decoded)) {
    throw new WhaleTalkError('BAD_FORMAT', '密文格式不正确，请检查是否完整复制');
  }
  return { text: decoded, tokens };
}

/* --------------------------------------------------------------------------
   Card template & mounting
   -------------------------------------------------------------------------- */

const TEMPLATE = `
  <div class="mod-wt-root">
    <div class="mod-wt-converter">
      <section class="mod-wt-pane" aria-label="明文">
        <div class="mod-wt-pane__head">
          <span class="mod-wt-label"><i class="mod-wt-dot" aria-hidden="true"></i><b>明文</b><span>PLAIN</span></span>
          <span class="mod-wt-meta">
            <span data-wt-plain-count>0 字</span>
            <button type="button" class="mod-wt-copy" data-wt-copy="plain" title="复制明文" aria-label="复制明文" disabled>${COPY_ICON}</button>
          </span>
        </div>
        <label class="mod-wt-sr-only" for="mod-wt-plain">明文</label>
        <textarea id="mod-wt-plain" class="mod-wt-input mod-wt-input--plain" data-wt-plain spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="输入或粘贴要翻译的明文……"></textarea>
      </section>

      <div class="mod-wt-actions">
        <button type="button" class="mod-wt-btn mod-wt-btn--encode" data-wt-encode>编码为鲸语${ARROW_R_ICON}</button>
        <button type="button" class="mod-wt-btn mod-wt-btn--decode" data-wt-decode>${ARROW_L_ICON}解码为明文</button>
      </div>

      <section class="mod-wt-pane mod-wt-pane--cipher" aria-label="鲸语密文">
        <div class="mod-wt-pane__head">
          <span class="mod-wt-label mod-wt-label--cipher"><i class="mod-wt-dot mod-wt-dot--cipher" aria-hidden="true"></i><b>鲸语</b><span>WHALE</span></span>
          <span class="mod-wt-meta">
            <span data-wt-cipher-count>0 词</span>
            <button type="button" class="mod-wt-copy" data-wt-copy="cipher" title="复制鲸语" aria-label="复制鲸语" disabled>${COPY_ICON}</button>
          </span>
        </div>
        <label class="mod-wt-sr-only" for="mod-wt-cipher">鲸语密文</label>
        <textarea id="mod-wt-cipher" class="mod-wt-input mod-wt-input--cipher" data-wt-cipher spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="输入或粘贴鲸语密文……&#10;解码会自动识别密文首尾的密语词。"></textarea>
      </section>
    </div>

    <div class="mod-wt-bar">
      <p class="mod-wt-status" data-wt-status data-tone="idle" role="status" aria-live="polite">
        <span class="mod-wt-status__dot" aria-hidden="true"></span>
        <span data-wt-status-text>等待输入</span>
      </p>
      <button type="button" class="mod-wt-clear" data-wt-clear disabled>${TRASH_ICON}清空</button>
    </div>

    <div class="mod-wt-settings" data-wt-settings>
      <div class="mod-wt-charset">
        <span class="mod-wt-charset__label">密语词</span>
        <span class="mod-wt-chip" data-wt-chip>大</span>
        <span class="mod-wt-chip" data-wt-chip>肥</span>
        <span class="mod-wt-chip" data-wt-chip>鱼</span>
        <span class="mod-wt-chip" data-wt-chip>～</span>
        <button type="button" class="mod-wt-edit" data-wt-edit aria-expanded="false" aria-controls="mod-wt-custom">${EDIT_ICON}自定义</button>
      </div>
      <span class="mod-wt-compat" data-wt-tokens-note>默认「大肥鱼～」· 可自定义 4 个字符</span>
    </div>

    <div class="mod-wt-custom" id="mod-wt-custom" data-wt-custom hidden>
      <div class="mod-wt-custom__top">
        <div class="mod-wt-custom__title">
          <span class="mod-wt-charset__label">密语词</span>
          <span class="mod-wt-badge" data-wt-badge data-tone="ok">4 / 4 已生效</span>
        </div>
        <span class="mod-wt-custom__hint" id="mod-wt-custom-hint">每个只能填 1 个字符或符号，4 个互不相同</span>
      </div>
      <div class="mod-wt-custom__grid">
        <label class="mod-wt-field" data-wt-field><span class="mod-wt-field__no">词 1</span><input class="mod-wt-token-input" data-wt-token-input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="第 1 个密语词" aria-describedby="mod-wt-custom-hint"></label>
        <label class="mod-wt-field" data-wt-field><span class="mod-wt-field__no">词 2</span><input class="mod-wt-token-input" data-wt-token-input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="第 2 个密语词" aria-describedby="mod-wt-custom-hint"></label>
        <label class="mod-wt-field" data-wt-field><span class="mod-wt-field__no">词 3</span><input class="mod-wt-token-input" data-wt-token-input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="第 3 个密语词" aria-describedby="mod-wt-custom-hint"></label>
        <label class="mod-wt-field" data-wt-field><span class="mod-wt-field__no">词 4</span><input class="mod-wt-token-input" data-wt-token-input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="第 4 个密语词" aria-describedby="mod-wt-custom-hint"></label>
      </div>
      <p class="mod-wt-custom__tip">支持单字、符号和 emoji；密文首尾会自动携带词表，解码时不看当前设置。</p>
      <p class="mod-wt-error" data-wt-error role="alert" hidden><span class="mod-wt-error__icon" aria-hidden="true">!</span><span data-wt-error-text></span></p>
      <div class="mod-wt-custom__foot">
        <span class="mod-wt-custom__note" data-wt-custom-note>修改合法即立刻生效并记住</span>
        <div class="mod-wt-custom__btns">
          <button type="button" class="mod-wt-ghost" data-wt-reset>恢复默认</button>
          <button type="button" class="mod-wt-done" data-wt-done>完成</button>
        </div>
      </div>
    </div>

    <p class="mod-wt-foot">LOCAL_ONLY // 趣味编码，仅在本机处理，不上传、不保存输入；仅记住密语词，请勿用于真实敏感信息。</p>
  </div>
`;

function copyWithSelection(textarea, text) {
  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    textarea.setSelectionRange(text.length, text.length);
    return ok;
  } catch {
    return false;
  }
}

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const $$ = (selector) => Array.from(container.querySelectorAll(selector));
  const refs = {
    plain: $('[data-wt-plain]'),
    cipher: $('[data-wt-cipher]'),
    plainCount: $('[data-wt-plain-count]'),
    cipherCount: $('[data-wt-cipher-count]'),
    copyPlain: $('[data-wt-copy="plain"]'),
    copyCipher: $('[data-wt-copy="cipher"]'),
    clear: $('[data-wt-clear]'),
    encode: $('[data-wt-encode]'),
    decode: $('[data-wt-decode]'),
    status: $('[data-wt-status]'),
    statusText: $('[data-wt-status-text]'),
    settings: $('[data-wt-settings]'),
    chips: $$('[data-wt-chip]'),
    tokensNote: $('[data-wt-tokens-note]'),
    edit: $('[data-wt-edit]'),
    custom: $('[data-wt-custom]'),
    inputs: $$('[data-wt-token-input]'),
    fields: $$('[data-wt-field]'),
    badge: $('[data-wt-badge]'),
    error: $('[data-wt-error]'),
    errorText: $('[data-wt-error-text]'),
    customNote: $('[data-wt-custom-note]'),
    reset: $('[data-wt-reset]'),
    done: $('[data-wt-done]')
  };

  let tokens = loadTokens();
  let customOpen = false;
  let customValid = true;
  let copyTimer = 0;
  let copyActive = null;
  let copyDoneText = '';
  let copyPrevStatus = null;
  let disposed = false;
  const controller = new AbortController();
  const { signal } = controller;

  let statusAnim = null;
  const pulseStatus = () => {
    if (prefersReducedMotion()) return;
    if (statusAnim) { try { statusAnim.cancel(); } catch {} }
    statusAnim = refs.status.animate([
      { opacity: 0.55, transform: 'translateX(-2px)' },
      { opacity: 1, transform: 'translateX(0px)' }
    ], {
      duration: MOTION.fast,
      easing: MOTION.easeFast
    });
    const anim = statusAnim;
    anim.finished.then(() => {
      if (statusAnim === anim) statusAnim = null;
    }).catch(() => {});
  };

  const setStatus = (text, tone = 'idle') => {
    const changed = refs.status.dataset.tone !== tone || refs.statusText.textContent !== text;
    refs.status.dataset.tone = tone;
    if (refs.statusText.textContent !== text) refs.statusText.textContent = text;
    if (changed && refs.status.isConnected) pulseStatus();
  };

  const updatePlainCount = () => {
    refs.plainCount.textContent = `${countPlainChars(refs.plain.value)} 字`;
  };

  const updateCipherCount = () => {
    refs.cipherCount.textContent = `${countCipherTokens(refs.cipher.value)} 词`;
  };

  const syncCipherHeight = () => {
    const min = window.innerWidth <= 760 ? 108 : 132;
    refs.cipher.style.height = 'auto';
    const needed = Math.max(min, Math.min(refs.cipher.scrollHeight + 2, 340));
    refs.cipher.style.height = `${needed}px`;
    refs.cipher.style.overflowY = refs.cipher.scrollHeight > needed + 1 ? 'auto' : 'hidden';
  };

  const syncButtons = () => {
    const hasPlain = refs.plain.value.length > 0;
    const hasCipher = refs.cipher.value.length > 0;
    refs.copyPlain.disabled = !hasPlain;
    refs.copyCipher.disabled = !hasCipher;
    refs.clear.disabled = !hasPlain && !hasCipher;
  };

  const resetCopyButton = (button) => {
    const key = button.dataset.wtCopy;
    const label = key === 'plain' ? '复制明文' : '复制鲸语';
    button.dataset.copied = 'false';
    button.innerHTML = COPY_ICON;
    button.title = label;
    button.setAttribute('aria-label', label);
  };

  const cancelCopyFeedback = () => {
    if (copyTimer) window.clearTimeout(copyTimer);
    copyTimer = 0;
    if (copyActive) resetCopyButton(copyActive);
    copyActive = null;
    copyDoneText = '';
    copyPrevStatus = null;
  };

  const renderTokensStrip = () => {
    refs.chips.forEach((chip, index) => {
      chip.textContent = tokens[index];
    });
    refs.tokensNote.textContent = isDefaultTokens(tokens)
      ? '默认「大肥鱼～」· 可自定义 4 个字符'
      : '自定义词表 · 分享时需使用相同 4 个字符';
  };

  const markCustomValid = () => {
    customValid = true;
    refs.fields.forEach((field) => {
      field.classList.remove('is-invalid');
      field.querySelector('input')?.removeAttribute('aria-invalid');
    });
    refs.error.hidden = true;
    refs.errorText.textContent = '';
    refs.badge.textContent = '4 / 4 已生效';
    refs.badge.dataset.tone = 'ok';
    refs.done.disabled = false;
    refs.customNote.textContent = '修改合法即立刻生效并记住';
  };

  const applyTokens = (nextTokens, source = 'custom') => {
    tokens = [...nextTokens];
    saveTokens(tokens);
    renderTokensStrip();

    if (refs.plain.value.trim()) {
      try {
        const cipher = encodeText(refs.plain.value, tokens);
        refs.cipher.value = cipher;
        cancelCopyFeedback();
        resetCopyButton(refs.copyCipher);
        updateCipherCount();
        syncCipherHeight();
        syncButtons();
        setStatus(source === 'reset' ? '已恢复默认词表 · 已重新编码' : '密语词已更新 · 已按新词表重新编码', 'ok');
        return;
      } catch {
        // Fall through to a neutral status if encoding somehow fails.
      }
    }
    if (refs.cipher.value.trim()) {
      setStatus('密语词已更新 · 解码会自动识别密文词表', 'ok');
    } else {
      setStatus(source === 'reset' ? '已恢复默认密语词' : '密语词已更新', 'ok');
    }
  };

  const encodeFromPlain = () => {
    cancelCopyFeedback();
    const value = refs.plain.value;
    if (!value.trim()) {
      setStatus('请先输入要编码的明文', 'warn');
      refs.plain.focus();
      return false;
    }
    try {
      const cipher = encodeText(value, tokens);
      refs.cipher.value = cipher;
      resetCopyButton(refs.copyCipher);
      updateCipherCount();
      syncCipherHeight();
      syncButtons();
      const chars = countPlainChars(value);
      const words = countCipherTokens(cipher);
      setStatus(`编码完成 · 明文 ${chars} 字 → 鲸语 ${words} 词`, 'ok');
      return true;
    } catch (error) {
      setStatus(error instanceof WhaleTalkError ? error.message : '编码失败，请稍后再试', 'warn');
      return false;
    }
  };

  const decodeFromCipher = () => {
    cancelCopyFeedback();
    const value = refs.cipher.value;
    if (!value.trim()) {
      setStatus('请先粘贴要解码的鲸语密文', 'warn');
      refs.cipher.focus();
      return false;
    }
    try {
      const result = decodeText(value);
      refs.plain.value = result.text;
      resetCopyButton(refs.copyPlain);
      updatePlainCount();
      updateCipherCount();
      syncButtons();
      setStatus(`解码完成 · 密语词 ${result.tokens.join(' / ')}`, 'ok');
      return true;
    } catch (error) {
      setStatus(error instanceof WhaleTalkError ? error.message : '密文格式不正确，请检查是否完整复制', 'warn');
      refs.cipher.focus();
      return false;
    }
  };

  const handleTokenInput = () => {
    const result = validateTokens(refs.inputs.map((input) => input.value));
    if (result.ok) {
      markCustomValid();
      const changed = result.tokens.some((token, index) => token !== tokens[index]);
      if (changed) applyTokens(result.tokens, 'custom');
    } else {
      customValid = false;
      const invalid = new Set(result.invalidIndexes.length ? result.invalidIndexes : [0]);
      refs.fields.forEach((field, index) => {
        const bad = invalid.has(index);
        field.classList.toggle('is-invalid', bad);
        const input = field.querySelector('input');
        if (bad) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      });
      refs.error.hidden = false;
      refs.errorText.textContent = result.message;
      refs.badge.textContent = '需要修正';
      refs.badge.dataset.tone = 'err';
      refs.done.disabled = true;
      refs.customNote.textContent = '修正后才能应用新密语词';
    }
  };

  const openCustom = () => {
    if (customOpen) return;
    customOpen = true;
    refs.settings.hidden = true;
    refs.custom.hidden = false;
    refs.edit.setAttribute('aria-expanded', 'true');
    refs.inputs.forEach((input, index) => {
      input.value = tokens[index];
    });
    markCustomValid();
    refs.inputs[0]?.focus({ preventScroll: true });
  };

  const closeCustom = () => {
    if (!customOpen) return;
    customOpen = false;
    refs.custom.hidden = true;
    refs.settings.hidden = false;
    refs.edit.setAttribute('aria-expanded', 'false');
    refs.edit.focus({ preventScroll: true });
  };

  const handleCopy = async (button, textarea, doneText) => {
    const text = textarea.value;
    if (!text) return;
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = copyWithSelection(textarea, text);
    if (disposed) return;

    if (!ok) {
      setStatus('复制失败 · 请手动全选复制', 'warn');
      textarea.focus();
      textarea.select();
      return;
    }

    if (copyActive && copyPrevStatus && refs.statusText.textContent === copyDoneText) {
      setStatus(copyPrevStatus.text, copyPrevStatus.tone);
    }
    cancelCopyFeedback();
    const previous = { text: refs.statusText.textContent, tone: refs.status.dataset.tone };
    copyActive = button;
    copyDoneText = doneText;
    copyPrevStatus = previous;
    button.dataset.copied = 'true';
    button.innerHTML = CHECK_ICON;
    button.title = '已复制';
    button.setAttribute('aria-label', '已复制');
    setStatus(doneText, 'ok');
    copyTimer = window.setTimeout(() => {
      if (disposed) return;
      copyTimer = 0;
      resetCopyButton(button);
      if (copyPrevStatus && refs.statusText.textContent === copyDoneText) {
        setStatus(copyPrevStatus.text, copyPrevStatus.tone);
      }
      copyActive = null;
      copyDoneText = '';
      copyPrevStatus = null;
    }, 1600);
  };

  refs.encode.addEventListener('click', encodeFromPlain, { signal });
  refs.decode.addEventListener('click', decodeFromCipher, { signal });

  refs.plain.addEventListener('input', () => {
    cancelCopyFeedback();
    updatePlainCount();
    syncButtons();
    if (refs.plain.value.trim()) {
      setStatus('明文已修改 · 点击「编码为鲸语」', 'idle');
    } else {
      setStatus('等待输入', 'idle');
    }
  }, { signal });

  refs.cipher.addEventListener('input', () => {
    cancelCopyFeedback();
    updateCipherCount();
    syncCipherHeight();
    syncButtons();
    if (refs.cipher.value.trim()) {
      setStatus('密文已修改 · 点击「解码为明文」', 'idle');
    } else {
      setStatus('等待输入', 'idle');
    }
  }, { signal });

  refs.clear.addEventListener('click', () => {
    cancelCopyFeedback();
    refs.plain.value = '';
    refs.cipher.value = '';
    resetCopyButton(refs.copyPlain);
    resetCopyButton(refs.copyCipher);
    updatePlainCount();
    updateCipherCount();
    syncCipherHeight();
    syncButtons();
    setStatus('已清空', 'idle');
  }, { signal });

  refs.copyPlain.addEventListener('click', () => {
    handleCopy(refs.copyPlain, refs.plain, '已复制明文');
  }, { signal });

  refs.copyCipher.addEventListener('click', () => {
    handleCopy(refs.copyCipher, refs.cipher, '已复制鲸语');
  }, { signal });

  refs.edit.addEventListener('click', openCustom, { signal });
  refs.inputs.forEach((input) => {
    input.addEventListener('input', handleTokenInput, { signal });
  });

  refs.reset.addEventListener('click', () => {
    refs.inputs.forEach((input, index) => {
      input.value = DEFAULT_TOKENS[index];
    });
    markCustomValid();
    const changed = DEFAULT_TOKENS.some((token, index) => token !== tokens[index]);
    if (changed) applyTokens(DEFAULT_TOKENS, 'reset');
    else setStatus('已恢复默认密语词', 'ok');
  }, { signal });

  refs.done.addEventListener('click', () => {
    if (!customValid) return;
    refs.inputs.forEach((input, index) => {
      input.value = tokens[index];
    });
    closeCustom();
  }, { signal });

  window.addEventListener('resize', () => {
    if (!disposed) syncCipherHeight();
  }, { signal });

  renderTokensStrip();
  resetCopyButton(refs.copyPlain);
  resetCopyButton(refs.copyCipher);
  updatePlainCount();
  updateCipherCount();
  syncButtons();
  syncCipherHeight();

  return function cleanup() {
    if (disposed) return;
    disposed = true;
    cancelCopyFeedback();
    if (statusAnim) { try { statusAnim.cancel(); } catch {} statusAnim = null; }
    controller.abort();
  };
}
