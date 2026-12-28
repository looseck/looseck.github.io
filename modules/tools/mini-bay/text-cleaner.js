/* --------------------------------------------------------------------------
   Mini tool: 文本净化器 (TEXT_PURIFIER.EXE)
   Pure local text cleaning: invisible characters, tracking links, messy line
   breaks, CJK/Latin spacing and privacy masking. No network requests, no
   pasted text persistence — only the rule toggles are stored in localStorage.
   -------------------------------------------------------------------------- */
import { readJSON, writeJSON } from '../../../shared/storage.js';
import { MOTION } from '../../../shared/motion.js';
import { prefersReducedMotion } from '../../../shared/dom.js';

const RULES_KEY = 'mod-text-cleaner-rules-v1';

const RULE_DEFS = Object.freeze([
  {
    key: 'invisible',
    label: '隐藏字符',
    hint: '清理零宽字符、BOM、软连字符与控制字符，统一不换行空格和换行符',
    icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.5 3.5 20.5 20.5M10.6 10.7a2.2 2.2 0 0 0 2.8 2.8M9.4 5.4A9.7 9.7 0 0 1 12 5c4.4 0 8 3.2 9.5 7-.5 1.3-1.3 2.5-2.3 3.5M6.2 7.2A11.6 11.6 0 0 0 2.5 12c1.5 3.8 5.1 7 9.5 7 1.4 0 2.8-.3 4-.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  {
    key: 'links',
    label: '洗净链接',
    hint: '移除 utm_* 与 B 站 / 公众号 / YouTube / X 等常见追踪参数，保留有意义参数与未知参数',
    icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10.2 13.8a3.6 3.6 0 0 0 5.1 0l2.4-2.4a3.6 3.6 0 0 0-5.1-5.1l-1.2 1.2M13.8 10.2a3.6 3.6 0 0 0-5.1 0l-2.4 2.4a3.6 3.6 0 0 0 5.1 5.1l1.2-1.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  {
    key: 'linebreaks',
    label: '整理换行',
    hint: '合并被硬换行拆开的段落，保留空行、标题、列表、引用与代码块',
    icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 6h18M3 12h15a3 3 0 0 1 0 6h-4M16 16l-2 2 2 2M3 18h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  {
    key: 'cjkSpace',
    label: '中英空格',
    hint: '在中英文 / 数字相邻处补一个空格，跳过链接、邮箱与代码',
    icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5h8M8 3v2c0 3.2-1.8 5.8-4.5 7.5M5.5 8.5c1 1.8 2.6 3.2 4.7 4M13 20l4-9 4 9M14.4 17h5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  },
  {
    key: 'privacy',
    label: '隐私打码',
    hint: '本地规则遮挡手机号、邮箱、身份证、银行卡与常见密钥，请人工复核',
    icon: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2 19 6v5.4c0 4.2-2.9 7.6-7 9.4-4.1-1.8-7-5.2-7-9.4V6l7-2.8Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m9 12 2 2 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  }
]);

const DEFAULT_RULES = Object.freeze({
  invisible: true,
  links: true,
  linebreaks: true,
  cjkSpace: false,
  privacy: false
});

const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="10" height="11" rx="2.2" stroke="currentColor" stroke-width="1.7"/><path d="M15 9V6.8A2.3 2.3 0 0 0 12.7 4.5H6.8A2.3 2.3 0 0 0 4.5 6.8v6.4a2.3 2.3 0 0 0 2.3 2.3H9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m5 12.5 4.6 4.6L19 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TRASH_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 7.5h15M9.5 7.5V5.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2v2.3M7 7.5l.8 11.1c.1.8.7 1.4 1.5 1.4h5.4c.8 0 1.4-.6 1.5-1.4L17 7.5M10.2 11v5.2M13.8 11v5.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const WAND_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10 3.5 11.7 7.8 16 9.5l-4.3 1.7L10 15.5 8.3 11.2 4 9.5l4.3-1.7L10 3.5z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m17.5 13.5.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z" fill="currentColor" opacity=".85"/></svg>';
const UNDO_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 7 4.8 11.2 9 15.4M5.2 11.2h8.3a5.3 5.3 0 0 1 0 10.6H10" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* --------------------------------------------------------------------------
   Rule definitions & pure transforms
   -------------------------------------------------------------------------- */

export { RULE_DEFS, DEFAULT_RULES, RULES_KEY };

function countCodePoints(text) {
  return Array.from(text).length;
}

export function loadRules() {
  const stored = readJSON(RULES_KEY, null);
  const rules = { ...DEFAULT_RULES };
  if (stored && typeof stored === 'object') {
    for (const def of RULE_DEFS) {
      if (typeof stored[def.key] === 'boolean') rules[def.key] = stored[def.key];
    }
  }
  return rules;
}

export function saveRules(rules) {
  const payload = {};
  for (const def of RULE_DEFS) payload[def.key] = Boolean(rules[def.key]);
  writeJSON(RULES_KEY, payload);
}

export function stripInvisible(text) {
  let count = 0;
  let out = text.replace(/\r\n?/g, '\n');
  out = out.replace(/[\u200B\u200C\u2060\uFEFF\u00AD]/g, () => {
    count += 1;
    return '';
  });
  out = out.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, () => {
    count += 1;
    return '';
  });
  out = out.replace(/\u00A0/g, () => {
    count += 1;
    return ' ';
  });
  out = out.replace(/[\u2028\u2029]/g, () => {
    count += 1;
    return '\n';
  });
  return { text: out, count };
}

const URL_RE = /https?:\/\/[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+/g;

const GENERIC_TRACKING = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'twclid',
  'igshid', 'igsh', 'mc_cid', 'mc_eid', 'yclid', '_hsenc', '_hsmi', 'mkt_tok',
  'oly_anon_id', 'oly_enc_id', 'vero_id', 'wickedid', 'rb_clickid', 's_cid',
  '_ga', '_gl', 'ref_src', 'ref_url', 'spm', 'scm',
  'share_source', 'share_medium', 'share_plat', 'share_session_id', 'share_tag',
  'share_from', 'share_times'
]);

const BILIBILI_TRACKING = new Set([
  'spm_id_from', 'vd_source', 'from_spmid', 'share_source', 'share_medium',
  'share_plat', 'share_session_id', 'share_tag', 'share_times', 'share_from',
  'share_id', 'unique_k', 'bbid', 'ts', 'buvid', 'up_id', 'plat_id', 'is_story_h5'
]);

const WECHAT_TRACKING = new Set([
  'scene', 'subscene', 'from', 'isappinstalled', 'clicktime', 'enterid', 'ascene',
  'devicetype', 'version', 'lang', 'nettype', 'fontscale', 'pass_ticket',
  'wx_header', 'exportkey', 'srcid', 'sharer_sharetime', 'sharer_shareid',
  'sharer_shareinfo', 'sharer_shareinfo_first', 'mpshare'
]);

const YOUTUBE_TRACKING = new Set(['si', 'pp', 'feature', 'ab_channel']);
const X_TRACKING = new Set(['s', 't', 'ref_src', 'ref_url']);

function hostMatches(host, suffixes) {
  const clean = host.toLowerCase();
  return suffixes.some((suffix) => clean === suffix || clean.endsWith(`.${suffix}`));
}

function isTrackingParam(name, host) {
  const key = String(name).toLowerCase();
  if (!key) return false;
  if (key.startsWith('utm_')) return true;
  if (GENERIC_TRACKING.has(key)) return true;
  if (hostMatches(host, ['bilibili.com', 'b23.tv']) && BILIBILI_TRACKING.has(key)) return true;
  if (hostMatches(host, ['mp.weixin.qq.com']) && WECHAT_TRACKING.has(key)) return true;
  if (hostMatches(host, ['youtube.com', 'youtu.be']) && YOUTUBE_TRACKING.has(key)) return true;
  if (hostMatches(host, ['twitter.com', 'x.com']) && X_TRACKING.has(key)) return true;
  return false;
}

function splitRawUrl(raw) {
  const match = raw.match(/^(https?:\/\/[^/?#]+)([^?#]*)(?:\?([^#]*))?(#.*)?$/i);
  if (!match) return null;
  let host;
  try {
    host = new URL(match[1]).hostname;
  } catch {
    return null;
  }
  return {
    base: match[1] + (match[2] || ''),
    query: match[3] || '',
    hash: match[4] || '',
    hasQuery: raw.includes('?'),
    host
  };
}

export function cleanLinks(text) {
  let links = 0;
  let removedParams = 0;
  const removedNames = new Set();

  const out = text.replace(URL_RE, (match) => {
    let url = match;
    let trailing = '';
    while (url.length > 8 && /[.,;:!?]$/.test(url)) {
      trailing = url.slice(-1) + trailing;
      url = url.slice(0, -1);
    }
    while (url.length > 8 && url.endsWith(')')
      && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) {
      trailing = ')' + trailing;
      url = url.slice(0, -1);
    }

    const parsed = splitRawUrl(url);
    if (!parsed || !parsed.hasQuery) return match;
    if (!parsed.query) {
      // Drop a dangling "?" when there were no parameters to keep.
      return parsed.base + parsed.hash + trailing;
    }

    const kept = [];
    let changed = false;
    for (const pair of parsed.query.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const rawKey = eq === -1 ? pair : pair.slice(0, eq);
      let key;
      try {
        key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
      } catch {
        key = rawKey;
      }
      if (isTrackingParam(key, parsed.host)) {
        changed = true;
        removedParams += 1;
        removedNames.add(key);
      } else {
        kept.push(pair);
      }
    }

    if (!changed) return match;
    links += 1;
    const query = kept.join('&');
    return parsed.base + (query ? `?${query}` : '') + parsed.hash + trailing;
  });

  return {
    text: out,
    links,
    removedParams,
    names: Array.from(removedNames)
  };
}

function isBlockLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return /^```/.test(trimmed)
    || /^#{1,6}\s/.test(trimmed)
    || /^>/.test(trimmed)
    || /^[-*+•·]\s+/.test(trimmed)
    || /^\d+[.)]\s+/.test(trimmed)
    || /^\d+、/.test(trimmed)
    || /^[一二三四五六七八九十]+、/.test(trimmed)
    || /^\|.*\|$/.test(trimmed)
    || /^([-*_])(?:\s*\1){2,}$/.test(trimmed)
    || /^ {2,}\S/.test(line);
}

export function cleanLineBreaks(text) {
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const result = [];
  let inFence = false;
  let merged = 0;
  let prevJoinable = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/[ \t]+$/g, '');
    const trimmed = line.trim();

    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      result.push(line);
      prevJoinable = false;
      continue;
    }
    if (inFence) {
      result.push(line);
      continue;
    }
    if (!trimmed) {
      result.push('');
      prevJoinable = false;
      continue;
    }
    if (isBlockLine(line)) {
      result.push(line);
      prevJoinable = false;
      continue;
    }
    if (!prevJoinable) {
      result.push(trimmed);
      prevJoinable = !/[:：]$/.test(trimmed);
      continue;
    }

    const prevIndex = result.length - 1;
    const prev = result[prevIndex];
    const leftChar = prev.slice(-1);
    const rightChar = trimmed.charAt(0);
    const separator = /[A-Za-z0-9]/.test(leftChar) && /[A-Za-z0-9]/.test(rightChar) ? ' ' : '';
    result[prevIndex] = prev + separator + trimmed;
    merged += 1;
    prevJoinable = !/[:：]$/.test(trimmed);
  }

  const out = result.join('\n').replace(/^\n+|\n+$/g, '').replace(/\n{3,}/g, '\n\n');
  const changed = out !== text;
  return {
    text: out,
    merged,
    lineTrimmed: merged === 0 && changed,
    changed
  };
}

const CJK_CHAR = '\\u3040-\\u30FF\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uAC00-\\uD7AF';
const CJK_THEN_ALNUM_RE = new RegExp(`([${CJK_CHAR}])([A-Za-z0-9])`, 'g');
const ALNUM_THEN_CJK_RE = new RegExp(`([A-Za-z0-9])([${CJK_CHAR}])`, 'g');
const PROTECTED_SPAN_RE = /```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>"'，。！？；：、（）【】《》]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g;

export function addCjkSpacing(text) {
  let added = 0;
  const transformPlain = (chunk) => chunk
    .replace(CJK_THEN_ALNUM_RE, (match, cjk, latin) => {
      added += 1;
      return `${cjk} ${latin}`;
    })
    .replace(ALNUM_THEN_CJK_RE, (match, latin, cjk) => {
      added += 1;
      return `${latin} ${cjk}`;
    });

  let out = '';
  let last = 0;
  let match;
  PROTECTED_SPAN_RE.lastIndex = 0;
  while ((match = PROTECTED_SPAN_RE.exec(text)) !== null) {
    if (match.index > last) out += transformPlain(text.slice(last, match.index));
    out += match[0];
    last = match.index + match[0].length;
  }
  if (last < text.length) out += transformPlain(text.slice(last));
  return { text: out, added };
}

const KEY_VALUE_RE = /\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret)(\s*[:=]\s*)(["']?)([A-Za-z0-9._~+/=-]{4,})\3/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi;
const KEY_PREFIX_RE = /\b(?:sk-(?:proj-)?[A-Za-z0-9_-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|xox[baprs]-[A-Za-z0-9-]{10,})/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const ID_CARD_RE = /(^|[^0-9A-Za-z])([1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx])(?![0-9A-Za-z])/g;
const BANK_CARD_RE = /(^|[^0-9A-Za-z])((?:\d[ -]?){15,18}\d)(?![0-9A-Za-z])/g;
const MOBILE_RE = /(^|[^0-9A-Za-z])(1[3-9]\d{9})(?![0-9A-Za-z])/g;
const LANDLINE_RE = /(^|[^0-9A-Za-z])(0\d{2,3})-(\d{7,8})(?![0-9A-Za-z])/g;

export function maskPrivacy(text) {
  const counts = { phone: 0, email: 0, id: 0, bank: 0, secret: 0 };
  let out = text;

  out = out.replace(KEY_VALUE_RE, (match, key, sep, quote, value) => {
    if (/^\[REDACTED/.test(value)) return match;
    counts.secret += 1;
    return `${key}${sep}${quote}[REDACTED]${quote}`;
  });

  out = out.replace(BEARER_RE, () => {
    counts.secret += 1;
    return 'Bearer [REDACTED]';
  });

  out = out.replace(KEY_PREFIX_RE, () => {
    counts.secret += 1;
    return '[REDACTED_KEY]';
  });

  out = out.replace(EMAIL_RE, (match) => {
    const at = match.lastIndexOf('@');
    const local = match.slice(0, at);
    const domain = match.slice(at);
    const keep = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
    counts.email += 1;
    return `${keep}***${domain}`;
  });

  out = out.replace(ID_CARD_RE, (match, prefix, id) => {
    counts.id += 1;
    return `${prefix}${id.slice(0, 3)}${'*'.repeat(11)}${id.slice(-4)}`;
  });

  out = out.replace(BANK_CARD_RE, (match, prefix, raw) => {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 16 || digits.length > 19) return match;
    counts.bank += 1;
    return `${prefix}${digits.slice(0, 4)} ${'*'.repeat(digits.length - 8)} ${digits.slice(-4)}`;
  });

  out = out.replace(MOBILE_RE, (match, prefix, phone) => {
    counts.phone += 1;
    return `${prefix}${phone.slice(0, 3)}****${phone.slice(-4)}`;
  });

  out = out.replace(LANDLINE_RE, (match, prefix, area, local) => {
    if (local.length <= 4) return match;
    counts.phone += 1;
    return `${prefix}${area}-${'*'.repeat(local.length - 4)}${local.slice(-4)}`;
  });

  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return { text: out, counts, total };
}

export function processText(text, rules = DEFAULT_RULES) {
  const details = {
    invisible: 0,
    links: 0,
    params: 0,
    paramsNames: [],
    breaks: 0,
    lineTrimmed: false,
    spaces: 0,
    masked: { phone: 0, email: 0, id: 0, bank: 0, secret: 0 },
    privacyTotal: 0
  };
  let out = String(text ?? '');

  if (rules.invisible) {
    const result = stripInvisible(out);
    out = result.text;
    details.invisible = result.count;
  }
  if (rules.links) {
    const result = cleanLinks(out);
    out = result.text;
    details.links = result.links;
    details.params = result.removedParams;
    details.paramsNames = result.names;
  }
  if (rules.linebreaks) {
    const result = cleanLineBreaks(out);
    out = result.text;
    details.breaks = result.merged;
    details.lineTrimmed = result.lineTrimmed;
  }
  if (rules.cjkSpace) {
    const result = addCjkSpacing(out);
    out = result.text;
    details.spaces = result.added;
  }
  if (rules.privacy) {
    const result = maskPrivacy(out);
    out = result.text;
    details.masked = result.counts;
    details.privacyTotal = result.total;
  }

  return { text: out, details, changed: out !== String(text ?? '') };
}

function summarizeResult(result, base) {
  const d = result.details;
  const parts = [];

  if (d.invisible) parts.push(`清理 ${d.invisible} 个不可见字符`);
  if (d.params) {
    const names = d.paramsNames.slice(0, 2).join('、');
    const suffix = d.paramsNames.length > 2 ? ' 等' : '';
    parts.push(`去掉 ${d.params} 个追踪参数${names ? `（${names}${suffix}）` : ''}`);
  } else if (d.links) {
    parts.push(`整理 ${d.links} 条链接`);
  }
  if (d.breaks) parts.push(`合并 ${d.breaks} 处乱换行`);
  if (d.lineTrimmed) parts.push('整理行尾与空行');
  if (d.spaces) parts.push(`补 ${d.spaces} 个中英空格`);
  if (d.privacyTotal) {
    const labels = { phone: '手机号', email: '邮箱', id: '证件号', bank: '银行卡', secret: '密钥' };
    const detail = Object.entries(d.masked)
      .filter(([, count]) => count > 0)
      .map(([key, count]) => `${labels[key]} ${count}`)
      .join(' · ');
    parts.push(`打码 ${d.privacyTotal} 项（${detail}）`);
  }

  if (parts.length) return { text: `已净化 · ${parts.join(' · ')}`, tone: 'ok' };
  if (result.text !== base) return { text: '已净化 · 已整理格式', tone: 'ok' };
  return { text: '已检查 · 没有需要清洗的内容', tone: 'idle' };
}

/* --------------------------------------------------------------------------
   Card template & mounting
   -------------------------------------------------------------------------- */

function chipMarkup() {
  return RULE_DEFS.map((def) => `
    <button type="button" class="mod-tc-chip" data-tc-rule="${def.key}" aria-pressed="false" title="${def.hint}">
      <span class="mod-tc-chip__icon" aria-hidden="true">${def.icon}</span>
      <span>${def.label}</span>
    </button>
  `).join('');
}

const TEMPLATE = `
  <div class="mod-tc-root">
    <div class="mod-tc-toolbar">
      <p class="mod-tc-status" data-tc-status data-tone="idle" role="status" aria-live="polite">
        <span class="mod-tc-status__dot" aria-hidden="true"></span>
        <span data-tc-status-text>等待输入</span>
      </p>
      <div class="mod-tc-tools">
        <button type="button" class="mod-tc-icon-btn" data-tc-copy title="复制结果" aria-label="复制结果" disabled>${COPY_ICON}</button>
        <button type="button" class="mod-tc-icon-btn" data-tc-clear title="清空" aria-label="清空输入" disabled>${TRASH_ICON}</button>
      </div>
    </div>

    <label class="mod-tc-sr-only" for="mod-tc-input">待净化文本</label>
    <textarea id="mod-tc-input" class="mod-tc-input" data-tc-input spellcheck="false" autocapitalize="off" autocorrect="off" placeholder="粘贴链接、长段落、聊天记录或日志……&#10;处理过程只在本机浏览器完成。" aria-describedby="mod-tc-hint"></textarea>

    <div class="mod-tc-meta">
      <span data-tc-count>0 字</span>
      <span class="mod-tc-meta__hint" id="mod-tc-hint">切换规则即时生效</span>
    </div>

    <div class="mod-tc-rules" role="group" aria-label="净化规则">
      <div class="mod-tc-rules__head" aria-hidden="true">
        <span class="mod-tc-rules__label">净化规则</span>
        <span class="mod-tc-rules__count">已开启 <b data-tc-rule-count>0</b> / 5</span>
      </div>
      <div class="mod-tc-rules__list">${chipMarkup()}</div>
    </div>

    <p class="mod-tc-foot">LOCAL_ONLY // 文本只在当前页面内存中处理，不上传、不保存；仅记住规则开关。</p>
  </div>
`;

function copyWithSelection(input, text) {
  try {
    input.focus();
    input.select();
    input.setSelectionRange(0, input.value.length);
    const ok = document.execCommand('copy');
    input.setSelectionRange(text.length, text.length);
    return ok;
  } catch {
    return false;
  }
}

export function mount(container) {
  container.innerHTML = TEMPLATE;

  const $ = (selector) => container.querySelector(selector);
  const refs = {
    input: $('[data-tc-input]'),
    status: $('[data-tc-status]'),
    statusText: $('[data-tc-status-text]'),
    count: $('[data-tc-count]'),
    ruleCount: $('[data-tc-rule-count]'),
    copy: $('[data-tc-copy]'),
    clear: $('[data-tc-clear]'),
    chips: Array.from(container.querySelectorAll('[data-tc-rule]'))
  };

  const rules = loadRules();
  let originalText = '';
  let hasSource = false;
  let copyTimer = 0;
  let applyTimer = 0;
  let pastePending = false;
  let pasteResetTimer = 0;
  let composing = false;
  let disposed = false;
  const controller = new AbortController();
  const { signal } = controller;

  const activeRuleCount = () => RULE_DEFS.reduce(
    (total, def) => total + (rules[def.key] ? 1 : 0),
    0
  );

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

  const updateCount = () => {
    const value = refs.input.value;
    if (!value) {
      refs.count.textContent = '0 字';
      return;
    }
    const chars = countCodePoints(value);
    const lines = value.split('\n').length;
    refs.count.textContent = `${chars} 字 · ${lines} 行`;
  };

  const updateButtons = () => {
    const hasText = refs.input.value.length > 0;
    refs.copy.disabled = !hasText;
    refs.clear.disabled = !hasText;
  };

  const syncChips = () => {
    refs.chips.forEach((chip) => {
      const key = chip.dataset.tcRule;
      chip.setAttribute('aria-pressed', rules[key] ? 'true' : 'false');
    });
    if (refs.ruleCount) refs.ruleCount.textContent = String(activeRuleCount());
  };

  const resetCopyButton = () => {
    if (copyTimer) window.clearTimeout(copyTimer);
    copyTimer = 0;
    refs.copy.dataset.copied = 'false';
    refs.copy.innerHTML = COPY_ICON;
    refs.copy.title = '复制结果';
    refs.copy.setAttribute('aria-label', '复制结果');
  };

  const cancelApply = () => {
    if (applyTimer) window.clearTimeout(applyTimer);
    applyTimer = 0;
    if (pasteResetTimer) window.clearTimeout(pasteResetTimer);
    pasteResetTimer = 0;
    pastePending = false;
  };

  const setInputValue = (text, { preserveCaret = false } = {}) => {
    if (refs.input.value === text) return;
    const caretStart = refs.input.selectionStart;
    const caretEnd = refs.input.selectionEnd;
    const focused = document.activeElement === refs.input;
    refs.input.value = text;
    if (preserveCaret && focused) {
      const max = text.length;
      try {
        refs.input.setSelectionRange(Math.min(caretStart ?? max, max), Math.min(caretEnd ?? max, max));
      } catch {}
    }
  };

  const refreshFromSource = ({ preserveCaret = false } = {}) => {
    cancelApply();
    const base = hasSource ? originalText : refs.input.value;
    if (!base) {
      originalText = '';
      hasSource = false;
      setInputValue('');
      resetCopyButton();
      setStatus('等待输入', 'idle');
      updateCount();
      updateButtons();
      return;
    }

    originalText = base;
    hasSource = true;

    if (activeRuleCount() === 0) {
      setInputValue(base, { preserveCaret });
      resetCopyButton();
      setStatus('未启用规则 · 显示原文', 'idle');
      updateCount();
      updateButtons();
      return;
    }

    const result = processText(base, rules);
    setInputValue(result.text, { preserveCaret });
    resetCopyButton();
    const summary = summarizeResult(result, base);
    setStatus(summary.text, summary.tone);
    updateCount();
    updateButtons();
  };

  const scheduleManualApply = () => {
    if (applyTimer) window.clearTimeout(applyTimer);
    setStatus('正在编辑 · 停手后自动净化', 'idle');
    applyTimer = window.setTimeout(() => {
      applyTimer = 0;
      if (disposed) return;
      refreshFromSource({ preserveCaret: true });
    }, 420);
  };

  refs.input.addEventListener('paste', () => {
    pastePending = true;
    if (pasteResetTimer) window.clearTimeout(pasteResetTimer);
    pasteResetTimer = window.setTimeout(() => {
      pastePending = false;
      pasteResetTimer = 0;
    }, 150);
  }, { signal });

  refs.input.addEventListener('compositionstart', () => {
    composing = true;
    cancelApply();
  }, { signal });

  refs.input.addEventListener('compositionend', () => {
    composing = false;
    const value = refs.input.value;
    if (!value || activeRuleCount() === 0) return;
    scheduleManualApply();
  }, { signal });

  refs.input.addEventListener('input', (event) => {
    const wasPaste = pastePending || event?.inputType === 'insertFromPaste';
    cancelApply();
    const value = refs.input.value;
    originalText = value;
    hasSource = value.length > 0;
    resetCopyButton();
    updateCount();
    updateButtons();

    if (!value) {
      setStatus('等待输入', 'idle');
      return;
    }

    if (activeRuleCount() === 0) {
      setStatus('未启用规则 · 显示原文', 'idle');
      return;
    }

    if (composing) {
      setStatus('正在编辑 · 停手后自动净化', 'idle');
      return;
    }

    if (wasPaste) {
      refreshFromSource({ preserveCaret: false });
      return;
    }

    scheduleManualApply();
  }, { signal });

  refs.chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.dataset.tcRule;
      if (!(key in rules)) return;
      rules[key] = !rules[key];
      syncChips();
      saveRules(rules);

      if (!refs.input.value && !hasSource) {
        cancelApply();
        setStatus('等待输入', 'idle');
        updateButtons();
        return;
      }
      if (!hasSource) {
        originalText = refs.input.value;
        hasSource = true;
      }
      refreshFromSource({ preserveCaret: false });
    }, { signal });
  });

  refs.clear.addEventListener('click', () => {
    cancelApply();
    refs.input.value = '';
    originalText = '';
    hasSource = false;
    resetCopyButton();
    updateCount();
    updateButtons();
    setStatus('已清空', 'idle');
    refs.input.focus();
  }, { signal });

  refs.copy.addEventListener('click', async () => {
    if (applyTimer) refreshFromSource({ preserveCaret: false });
    const text = refs.input.value;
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
    if (!ok) ok = copyWithSelection(refs.input, text);
    if (disposed) return;

    if (!ok) {
      setStatus('复制失败 · 请手动全选复制', 'warn');
      refs.input.focus();
      refs.input.select();
      return;
    }

    const previous = { text: refs.statusText.textContent, tone: refs.status.dataset.tone };
    setStatus('已复制到剪贴板', 'ok');
    refs.copy.dataset.copied = 'true';
    refs.copy.innerHTML = CHECK_ICON;
    refs.copy.title = '已复制';
    refs.copy.setAttribute('aria-label', '已复制');
    if (copyTimer) window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      if (disposed) return;
      resetCopyButton();
      if (refs.statusText.textContent === '已复制到剪贴板') setStatus(previous.text, previous.tone);
    }, 1600);
  }, { signal });

  syncChips();
  updateCount();
  updateButtons();

  return function cleanup() {
    if (disposed) return;
    disposed = true;
    cancelApply();
    if (copyTimer) window.clearTimeout(copyTimer);
    copyTimer = 0;
    if (statusAnim) { try { statusAnim.cancel(); } catch {} statusAnim = null; }
    controller.abort();
  };
}
