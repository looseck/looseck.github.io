/**
 * 赛博垃圾桶 — 卡面矢量图形（内联 SVG，零外部素材）
 * 每个图标都是 64×64 视口里的线稿，描边用 currentColor 跟随卡框稀有度色。
 * 只输出标记字符串，不碰 DOM，可在任意容器里 innerHTML 使用。
 */

const SHAPES = {
  /* --- N 废料 ------------------------------------------------------- */
  'n-cable': '<path d="M14 50c0-10 10-10 10-18s-8-8-8-16"/><path d="M38 14h10M38 20h10"/><path d="M46 14v10"/><path d="M14 50h8"/><circle cx="40" cy="44" r="6"/><path d="M40 38v-6"/>',
  'n-box': '<path d="M10 26l22-10 22 10v22L32 58 10 48z"/><path d="M10 26l22 10 22-10M32 36v22"/><path d="M21 21l22 10"/>',
  'n-chopsticks': '<path d="M14 52L46 12"/><path d="M22 54L54 14"/><path d="M12 46l6 6"/><path d="M48 8l6 6"/>',
  'n-coupon': '<path d="M12 20h40v8a6 6 0 000 12v8H12v-8a6 6 0 000-12z"/><path d="M28 24l-8 16"/><path d="M40 24l-8 16"/><path d="M36 24h6M36 40h6"/>',
  'n-badge': '<rect x="16" y="12" width="32" height="40" rx="4"/><circle cx="32" cy="26" r="7"/><path d="M24 40h16M26 46h12"/>',
  'n-sock': '<path d="M22 12h16v18c0 8-4 12-10 14l-6 2c-4 1-8-2-8-6s3-7 7-8l1-2z"/><path d="M22 18h16"/>',
  'n-pen': '<path d="M16 48l6-14 22-22 8 8-22 22z"/><path d="M18 52l4-8"/><path d="M38 18l8 8"/>',
  'n-tissue': '<path d="M18 30h28l4 22H14z"/><path d="M26 30c0-8 4-12 6-12s6 4 6 12"/><path d="M32 22v-6"/><path d="M22 40h20"/>',

  /* --- R 电子小垃圾 -------------------------------------------------- */
  'r-buzzword': '<rect x="8" y="18" width="48" height="28" rx="6"/><path d="M18 28h8M18 36h20M34 28h12"/><path d="M44 36h4"/>',
  'r-sticker': '<path d="M10 30c6-8 14-10 20-6 8-6 18-2 20 8 6 4 6 12-2 16-6 6-14 6-20 2-8 4-18 0-20-8-4-3-3-9 2-12z"/><circle cx="24" cy="30" r="3"/><path d="M36 26c4 0 6 3 6 6M20 40c4 3 10 4 14 2"/>',
  'r-balm': '<path d="M26 12h12v8H26z"/><path d="M22 20h20v30a4 4 0 01-4 4H26a4 4 0 01-4-4z"/><path d="M22 32h20"/><path d="M30 42h4"/>',
  'r-toothpick': '<path d="M10 54L46 16"/><path d="M46 16l8 8-8 8"/><circle cx="16" cy="48" r="4"/><path d="M20 44l4 4"/>',
  'r-mug': '<path d="M14 22h28v22a6 6 0 01-6 6H20a6 6 0 01-6-6z"/><path d="M42 28h6a6 6 0 010 12h-6"/><path d="M16 22c4-6 12-6 16 0"/><path d="M20 34h14"/>',
  'r-usb': '<rect x="18" y="8" width="16" height="28" rx="3"/><path d="M18 36h16l6 8v10H12V44z"/><path d="M24 8v10M28 8v10"/><path d="M18 48h8"/>',
  'r-mousepad': '<rect x="9" y="18" width="46" height="28" rx="4"/><path d="M9 38h46"/><circle cx="20" cy="28" r="4"/><path d="M40 26h8"/>',
  'r-pin': '<circle cx="32" cy="26" r="14"/><circle cx="27" cy="22" r="2"/><circle cx="37" cy="22" r="2"/><path d="M24 32c4 4 12 4 16 0"/><path d="M26 40l6 12 6-12"/>',

  /* --- SR 有点东西 ---------------------------------------------------- */
  'sr-saltedfish': '<path d="M8 32c8-10 24-14 34-8l12-8v32l-12-8c-10 6-26 2-34-8z"/><circle cx="22" cy="28" r="2.5"/><path d="M34 24c4 4 4 12 0 16"/>',
  'sr-keyboard': '<rect x="6" y="20" width="52" height="26" rx="4"/><path d="M13 28h4M21 28h4M29 28h4M37 28h4M45 28h4"/><path d="M16 36h4M24 36h4M32 36h4M40 36h4"/><path d="M22 42h20"/>',
  'sr-excode': '<path d="M22 16h28a4 4 0 014 4v24a4 4 0 01-4 4H22l-10-16z"/><path d="M28 26l-5 6 5 6"/><path d="M42 26l5 6-5 6"/><path d="M34 24l-4 16"/>',
  'sr-cup': '<path d="M24 12h16v10H24z"/><path d="M18 22h28v28a6 6 0 01-6 6H24a6 6 0 01-6-6z"/><path d="M18 36h28"/><path d="M26 44c2 2 4 2 6 0"/>',
  'sr-gpu': '<rect x="8" y="18" width="48" height="26" rx="4"/><circle cx="20" cy="31" r="7"/><circle cx="40" cy="31" r="7"/><path d="M20 24v14M13 31h14M40 24v14M33 31h14"/><path d="M16 44v8M28 44v8M40 44v8"/>',
  'sr-leave': '<path d="M14 14h28l8 8v28H14z"/><path d="M42 14v8h8"/><path d="M22 28h18M22 36h18M22 44h10"/><circle cx="42" cy="44" r="8"/><path d="M38 44l3 3 5-6"/>',

  /* --- SSR 离谱大奖 --------------------------------------------------- */
  'ssr-bing': '<circle cx="32" cy="32" r="20"/><path d="M32 12v40M12 32h40"/><path d="M20 20l24 24M44 20L20 44"/><path d="M32 26c4 0 6 3 6 6s-2 6-6 6-6-3-6-6 2-6 6-6z"/>',
  'ssr-rune': '<rect x="16" y="8" width="32" height="44" rx="3"/><path d="M24 18l8 6 8-6"/><path d="M24 34h16"/><path d="M24 42h16"/><path d="M32 26v22"/><path d="M22 54l10 6 10-6"/>',
  'ssr-fatfish': '<path d="M6 32c10-12 30-16 40-8l12-10v36l-12-10c-10 8-30 4-40-8z"/><circle cx="22" cy="26" r="3"/><path d="M36 22c6 6 6 14 0 20"/><path d="M14 32c3 2 6 2 9 0"/>',
  'ssr-permit': '<path d="M12 12h40v14H12z"/><path d="M12 26h40v26H12z"/><path d="M20 20h10"/><circle cx="24" cy="40" r="6"/><path d="M36 34h10M36 42h10M36 48h6"/>',

  /* --- UR 虚空隐藏 ---------------------------------------------------- */
  'ur-offwork': '<circle cx="32" cy="24" r="10"/><path d="M32 34v14"/><path d="M18 42c0-6 6-10 14-10s14 4 14 10"/><path d="M10 48h44"/><path d="M46 14l4 4M18 14l-4 4M32 8v4"/>',
  'ur-engine': '<circle cx="32" cy="32" r="14"/><circle cx="32" cy="32" r="4"/><path d="M32 18v-8M32 54v-8M18 32h-8M54 32h-8"/><path d="M22 22l-6-6M42 42l6 6M42 22l6-6M22 42l-6 6"/><path d="M10 8h12M42 56h12"/>'
};

/** 返回单张卡面的完整 SVG 标记 */
export function cardArt(cardId) {
  const shape = SHAPES[cardId] || SHAPES['n-box'];
  return `<svg class="vg-card-art" viewBox="0 0 64 64" role="img" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`;
}

export function hasArt(cardId) {
  return Boolean(SHAPES[cardId]);
}

export const ART_IDS = Object.keys(SHAPES);

/** 垃圾桶本体（HUD 主视觉，纯标记，颜色由 CSS 变量控制） */
export const BIN_MARKUP = `
<svg class="vg-bin-art" viewBox="0 0 120 150" aria-hidden="true" focusable="false">
  <path class="vg-bin-lid" d="M14 34h92l-8-16H22z"/>
  <rect class="vg-bin-handle" x="50" y="12" width="20" height="8" rx="4"/>
  <path class="vg-bin-body" d="M20 36h80l-8 96a10 10 0 0 1-10 9H38a10 10 0 0 1-10-9z"/>
  <path class="vg-bin-rib" d="M33 52v72M60 52v72M87 52v72"/>
  <path class="vg-bin-strip" d="M30 74h60"/>
  <circle class="vg-bin-eye" cx="45" cy="96" r="6"/>
  <circle class="vg-bin-eye" cx="75" cy="96" r="6"/>
  <path class="vg-bin-mouth" d="M46 116c9 6 19 6 28 0"/>
</svg>`;
