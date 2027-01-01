/* ============================================================================
 * 赛博垃圾桶 · 像素美术资源（16-bit）
 * 全部图形由字符矩阵 → SVG <rect> / Canvas 像素矩阵拼出，无外部图片、无平滑 path、无 blur。
 * viewBox 统一 0 0 16 16 + shape-rendering="crispEdges"，16×16 图标在 12×12 内容区居中（四边留 2 格）。
 * ========================================================================== */

/** 全局 16-bit 调色板（字符 → hex） */
export const PALETTE = {
  k: '#0B0F14', // 像素描边
  w: '#E6F1D8', // 主文字 / 高光
  g: '#7A8494', // N 灰
  d: '#3A4757', // 暗灰 / 金属
  D: '#2A3646', // 更深
  c: '#38BDF8', // R 青
  C: '#1E78A8', // 暗青
  p: '#C084FC', // SR 紫
  v: '#7A4CB0', // 暗紫
  y: '#FFCC33', // SSR 金
  Y: '#B08A1E', // 暗金
  r: '#FF3366', // UR 红
  R: '#A81F45', // 暗红
  m: '#FF7BD5', // 粉
  o: '#FF8C42', // 橙
  b: '#B07C4F', // 纸箱棕
  B: '#6E4A2C', // 暗棕
  s: '#F4C9A0', // 肤色
  t: '#00FFCC', // 故障青 / LED
  l: '#9BE564', // 终端绿
  L: '#4E8A38', // 暗绿
  n: '#1B2634'  // 深蓝黑
};

/* ---------------------------------------------------------------------------
 * 图标字符矩阵：全部 12×12，构建时四周补 2 格成 16×16
 * ------------------------------------------------------------------------- */
const ICON_12 = {
  /* -------- N 废料 -------- */
  'n-cable': [
    '............',
    '.kkkk.......',
    '.kcck.......',
    '.kck.kkkk...',
    '.kck.kccck..',
    '.kkk.kc.kc..',
    '.....kk.kk..',
    '..r...kcck..',
    '.rtr...kkk..',
    '..r.........',
    '............',
    '............'
  ],
  'n-box': [
    '............',
    '.kk.k..kk...',
    '.kBkkBBkkk..',
    '..kBBBBBBk..',
    '.kBBBBwwBBk.',
    '.kBBBBwwBBk.',
    '.kBBBBBBBBk.',
    '.kBBBBBBBBk.',
    '.kBBBBBBBBk.',
    '.kBBBBBBBBk.',
    '.kkkkkkkkkk.',
    '............'
  ],
  'n-chopsticks': [
    '......bbb...',
    '.....bbb....',
    '....bbb.....',
    '...bbb......',
    '....bb......',
    '.rrrrrrrr...',
    '.rrrrrrrr...',
    '......bb....',
    '.....bbb....',
    '....bbb.....',
    '...bbb......',
    '............'
  ],
  'n-coupon': [
    '............',
    '.kkkkkkkkkk.',
    '.kyyyyyyyyk.',
    '.kykkkyyyyk.',
    '.kykkyyyykk.',
    '.kyyyyyyyyk.',
    '.kkkyyykkky.',
    '.kyyykkkyyk.',
    '.kyyyyyyyyk.',
    '.kyyyyyyyyk.',
    '.kkkkkkkkkk.',
    '............'
  ],
  'n-badge': [
    '....rr......',
    '...r..r.....',
    '...rrrr.....',
    '....rr......',
    '..kkkkkk....',
    '..kcccck....',
    '..kcssck....',
    '..kcssck....',
    '..kc..ck....',
    '..kcccck....',
    '..kkkkkk....',
    '............'
  ],
  'n-sock': [
    '............',
    '......kkkk..',
    '......kwwk..',
    '......kwwk..',
    '......kwwk..',
    '......krrk..',
    '......kwwk..',
    '.kkkkkkwwk..',
    '.kwwwwwwrk..',
    '.kwwwwwwk...',
    '..kkkkkk....',
    '............'
  ],
  'n-pen': [
    '............',
    '...kkkk.....',
    '..kggggk....',
    '..kggggk....',
    '..kkkkkk....',
    '..kddddk....',
    '..kddddk....',
    '..kdwwdk....',
    '..kddddk....',
    '..kddddk....',
    '...kddk.....',
    '....kk......'
  ],
  'n-tissue': [
    '............',
    '.....ww.....',
    '....wwww....',
    '...wwwwww...',
    '..kkkkkkkk..',
    '..kcccccck..',
    '..kcwwccck..',
    '..kcccccck..',
    '..kcccccck..',
    '..kcccccck..',
    '..kkkkkkkk..',
    '............'
  ],

  /* -------- R 电子小垃圾 -------- */
  'r-buzzword': [
    '............',
    '.kkkkkkkkkk.',
    '.kppppppppk.',
    '.kpwwwwpppk.',
    '.kppppppppk.',
    '.kpwwwppppk.',
    '.kppppppppk.',
    '.kccppppppk.',
    '.kkkkkkkkkk.',
    '.....kkk....',
    '.....k......',
    '............'
  ],
  'r-sticker': [
    '............',
    '....kkkkk...',
    '...kmmmmmk..',
    '..kmwkmkwmk.',
    '..kmmmmmmmk.',
    '..kmmkkkmmk.',
    '.kkmmmmmmmk.',
    '.kmmkmmmmk..',
    '..k..kkkk...',
    '............',
    '............',
    '............'
  ],
  'r-balm': [
    '............',
    '....kkkk....',
    '....kwwk....',
    '....kwwk....',
    '...kkkkkk...',
    '...kllllk...',
    '...klwwlk...',
    '...klwwlk...',
    '...kllllk...',
    '...kllllk...',
    '...kkkkkk...',
    '............'
  ],
  'r-toothpick': [
    '............',
    '..........kk',
    '.........kck',
    '........kck.',
    '.......kbk..',
    '......kbk...',
    '.....kbk....',
    '....kbk.....',
    '...kbk......',
    '..kbk.......',
    '..kk........',
    '............'
  ],
  'r-mug': [
    '............',
    '.kkkkkkkk...',
    '.kwwwwwwk...',
    '.kwbbwwwk.kk',
    '.kwwbbwwk.kk',
    '.kwbbwwwk.kk',
    '.kwwwwwwk...',
    '.kkkkkkkk...',
    '..kkkkkk....',
    '............',
    '............',
    '............'
  ],
  'r-usb': [
    '............',
    '....kkkk....',
    '....kyyk....',
    '....kyyk....',
    '...kkkkkk...',
    '..kggggggk..',
    '..kgddddgk..',
    '..kgdggdgk..',
    '..kgddddgk..',
    '..kggggggk..',
    '..kkkkkkkk..',
    '............'
  ],
  'r-mousepad': [
    '............',
    '.kkkkkkkkkk.',
    '.kcccccccck.',
    '.kcCddddCck.',
    '.kcdddddddk.',
    '.kcddtdddck.',
    '.kcdddddddk.',
    '.kcdddddddk.',
    '.kcCddddCck.',
    '.kcccccccck.',
    '.kkkkkkkkkk.',
    '............'
  ],
  'r-pin': [
    '............',
    '...kkkkkk...',
    '..kyyyyyyk..',
    '.kykkyyykyk.',
    '.kykkyyykyk.',
    '.kyyyyyyyyk.',
    '.kyykkyyyyk.',
    '..kykkkkyk..',
    '...kyyyyk...',
    '....kkkk....',
    '.....gg.....',
    '......g.....'
  ],

  /* -------- SR 有点东西 -------- */
  'sr-saltedfish': [
    '............',
    '............',
    '..kkkkkkk...',
    '.kccccccck.k',
    'kcwckcccccck',
    'kcwckccccckk',
    'kcccccccck.k',
    '.kcckkkcck..',
    '..kkkkkkk...',
    '............',
    '............',
    '............'
  ],
  'sr-keyboard': [
    '............',
    '.kkkkkkkkkk.',
    '.kgcgpygrgk.',
    '.kgkgkgkgkk.',
    '.kgcgpygrgk.',
    '.kgkgkgkgkk.',
    '.kgcgpygrgk.',
    '.kgkgkgkgkk.',
    '.kgwwwwwwgk.',
    '.kkkkkkkkkk.',
    '............',
    '............'
  ],
  'sr-excode': [
    '............',
    '.kkkkkkkkkk.',
    '.kddddddddk.',
    '.kdkdkdkkdk.',
    '.kcccccccck.',
    '.kpwpwpwppk.',
    '.kllllllllk.',
    '.kwwwwwwwwk.',
    '.kllllllllk.',
    '.kkkkkkkkkk.',
    '............',
    '............'
  ],
  'sr-cup': [
    '............',
    '....kkkk....',
    '...kggggk...',
    '...kggggk...',
    '..kkkkkkkk..',
    '..kppppppk..',
    '..kpvpppvk..',
    '..kppppppk..',
    '..kttppvtk..',
    '..kpvvvvpk..',
    '..kkkkkkkk..',
    '..k.k..k.k..'
  ],
  'sr-gpu': [
    '............',
    '.kkkkkkkkkk.',
    '.kddddddddk.',
    '.kdcckkccdk.',
    '.kdckkkkcdk.',
    '.kdckkkkcdk.',
    '.kdcckkccdk.',
    '.kddddddddk.',
    '.kdcckkccdk.',
    '.kdckkkkcdk.',
    '.kkkkkkkkkk.',
    '.y..y..y....'
  ],
  'sr-leave': [
    '............',
    '..kkkkkkkk..',
    '..kwwwwwwk..',
    '..kwddddwk..',
    '..kwwwwwwk..',
    '..kwddddwk..',
    '..kwwwwwwk..',
    '..kwwrrwwk..',
    '..kwrkrkwk..',
    '..kwwrrwwk..',
    '..kkkkkkkk..',
    '............'
  ],

  /* -------- SSR 离谱大奖 -------- */
  'ssr-bing': [
    '............',
    '....kkkk....',
    '..kkyyyykk..',
    '.kyYyyyyYyk.',
    '.kyyywwyyyk.',
    '.kYyywwyyyk.',
    '.kyyywwyyyk.',
    '.kyYyyyyYyk.',
    '..kkyyyykk..',
    '....kkkk....',
    '............',
    '............'
  ],
  'ssr-rune': [
    '............',
    '..kkkkkkkk..',
    '..kyyyyyyk..',
    '..kyrrrryk..',
    '..kyrttryk..',
    '..kyrttryk..',
    '..kyrrrryk..',
    '..kyrttryk..',
    '..kyrryryk..',
    '..kyyyyyyk..',
    '..kkkkkkkk..',
    '............'
  ],
  'ssr-fatfish': [
    '............',
    '....kkkkk...',
    '..kklllllkk.',
    '.klwlllllllk',
    'kllllllllllk',
    'kllklllllyyk',
    'kllkllllykk.',
    '.kllllyyk...',
    '..kkkllk....',
    '....kk......',
    '............',
    '............'
  ],
  'ssr-permit': [
    '............',
    '.kkkkkkkkkk.',
    '.kyyyyyyyyk.',
    '.kywwwwwwyk.',
    '.kywllllwyk.',
    '.kywllmlwyk.',
    '.kywwwwwwyk.',
    '.kyyrrrryyk.',
    '.kyyyyyyyyk.',
    '.kkkkkkkkkk.',
    '............',
    '............'
  ],

  /* -------- UR 虚空隐藏 -------- */
  'ur-offwork': [
    '............',
    '.rkkkkkkkk..',
    '..kmtmtmtk..',
    '..kttttttk..',
    '..ktkkkttk..',
    '..ktkdkttk.r',
    '..ktkdkttk..',
    '..ktkkdttk..',
    '..kttkdttk..',
    '..kmttttmk..',
    '..kkkkkkkk..',
    '............'
  ],
  'ur-engine': [
    '............',
    '....kmmk....',
    '..kkttttkk..',
    '.kttkmmkttk.',
    '.ktkmttmktk.',
    '.kpktwwtkpk.',
    '.kpktwwtkpk.',
    '.ktkmttmktk.',
    '.kttkmmkttk.',
    '..kkttttkk..',
    '....kmmk....',
    '............'
  ]
};

/* ---------------------------------------------------------------------------
 * UI 像素小图标（12×12 → 16×16）
 * ------------------------------------------------------------------------- */
const UI_12 = {
  coin: [
    '............',
    '...kkkkkk...',
    '..kyyyyyyk..',
    '.kyyykkyyyk.',
    '.kyyykkyyyk.',
    '.kyyyyyyyyk.',
    '.kyyykkyyyk.',
    '.kyyykkyyyk.',
    '..kyyyyyyk..',
    '...kkkkkk...',
    '............',
    '............'
  ],
  book: [
    '............',
    '.kkkkkkkkkk.',
    '.kwwwwwwwwk.',
    '.kwgggggwwk.',
    '.kwwwwwwwwk.',
    '.kwlllllwwk.',
    '.kwwwwwwwwk.',
    '.kwllllllwk.',
    '.kwwwwwwwwk.',
    '.kkkkkkkkkk.',
    '............',
    '............'
  ],
  cart: [
    '............',
    '.kkkkkkkkkk.',
    '.kcccccccck.',
    '.kcwkwkwwck.',
    '.kcccccccck.',
    '.kcrrcrrcck.',
    '.kcccccccck.',
    '.kcyycyycck.',
    '.kcggggggck.',
    '.kkkkkkkkkk.',
    '............',
    '............'
  ],
  note: [
    '............',
    '.....kkkkkk.',
    '.....kppppk.',
    '.....kpkkpk.',
    '.....kpkkpk.',
    '.....kpkkpk.',
    '..kkkkpkkpk.',
    '.kpppkpkkpk.',
    '.kppppkkkpk.',
    '..kkkk..kkk.',
    '............',
    '............'
  ],
  'note-off': [
    '............',
    '.....kkkkkk.',
    '.....kggggk.',
    '.....kgkkgk.',
    '.....kgkkgk.',
    '.rr..kgkkgk.',
    '..rr.kgkkgk.',
    '...rrgkkkk..',
    '..krrrgk....',
    '.krrrrk.....',
    '.kk..k......',
    '............'
  ],
  question: [
    '............',
    '...kkkkkk...',
    '..kggggggk..',
    '..kgk..kgk..',
    '..kk...kgk..',
    '......kggk..',
    '.....kgkk...',
    '.....kgk....',
    '.....kkk....',
    '.....kgk....',
    '.....kkk....',
    '............'
  ]
};

/* ---------------------------------------------------------------------------
 * 垃圾桶 16×16 像素矩阵（Canvas 舞台与 SVG 共用）
 * 上半 0–6 行为桶盖（可单独抬起 / 弹开），7–15 行为桶身（含眼睛与嘴）
 * ------------------------------------------------------------------------- */
const BIN_LID_ROWS = [
  '................',
  '......kkkk......',
  '.....klddlk.....',
  '..kkkkkkkkkkkk..',
  '.kllllllllllllk.',
  '.kyyddddddddddk.',
  '..kkkkkkkkkkkk..'
];
const BIN_BODY_HEAD = [
  '...kllllllllk...',
  '...kldccdddnk...',
  '...klddddddnk...',
  '...klddddddnk...'
];
const BIN_BODY_EYES_OPEN = [
  '...kldlldllnk...',
  '...klddkkddnk...'
];
const BIN_BODY_EYES_CLOSED = [
  '...kldkkdkknk...',
  '...klddkkddnk...'
];
const BIN_BODY_FEET = [
  '...klddddddnk...',
  '...kndddddnnk...',
  '..kkkk....kkkk..'
];
for (const rows of [BIN_LID_ROWS, BIN_BODY_HEAD, BIN_BODY_EYES_OPEN, BIN_BODY_EYES_CLOSED, BIN_BODY_FEET]) {
  for (const row of rows) {
    if (row.length !== 16) throw new Error('bin row must be 16 chars: ' + row + ' (' + row.length + ')');
  }
}

/** 组装完整 16 行矩阵 */
export function binRows(eyes = 'closed') {
  return [
    ...BIN_LID_ROWS,
    ...BIN_BODY_HEAD,
    ...(eyes === 'open' ? BIN_BODY_EYES_OPEN : BIN_BODY_EYES_CLOSED),
    ...BIN_BODY_FEET
  ];
}

export const BIN_PALETTES = {
  default: { k: '#06090D', l: '#9BE564', y: '#FFCC33', d: '#22364A', n: '#15222F', c: '#2E9FB8', t: '#9BE564' },
  gold: { k: '#06090D', l: '#FFCC33', y: '#FF3366', d: '#3D2C0E', n: '#281B07', c: '#FF3366', t: '#FFCC33' }
};

/** 每张卡的像素尺寸：16×16 */
export const SPRITE_SIZE = 16;

/* ---------------------------------------------------------------------------
 * 矩阵 → 横向合并的 <rect> 串
 * ------------------------------------------------------------------------- */
function pad12to16(rows) {
  const out = [];
  for (let i = 0; i < 16; i += 1) {
    if (i < 2 || i > 13) { out.push('................'); continue; }
    out.push('..' + rows[i - 2] + '..');
  }
  return out;
}

function rowsToRects(rows, palette, x0 = 0, y0 = 0) {
  let markup = '';
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') { x += 1; continue; }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run += 1;
      const color = palette[ch] || PALETTE[ch] || '#FF00FF';
      markup += `<rect x="${x0 + x}" y="${y0 + y}" width="${run}" height="1" fill="${color}"/>`;
      x += run;
    }
  }
  return markup;
}

function svgWrap(inner, cls = 'vg-px-art', extra = '') {
  return `<svg class="${cls}" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true" focusable="false"${extra}>${inner}</svg>`;
}

const CARD_CACHE = new Map();

/** 卡牌 16×16 像素图标（统一复用：图鉴 / 商店 / 单抽 / 十连 / 详情） */
export function cardArt(cardId) {
  if (CARD_CACHE.has(cardId)) return CARD_CACHE.get(cardId);
  const rows = ICON_12[cardId];
  if (!rows) return '';
  const markup = svgWrap(rowsToRects(pad12to16(rows), PALETTE));
  CARD_CACHE.set(cardId, markup);
  return markup;
}

export function hasArt(cardId) {
  return Boolean(ICON_12[cardId]);
}

export const ART_IDS = Object.keys(ICON_12);

const ICON_CACHE = new Map();
/** HUD / 按钮用的像素小图标：coin / book / cart / note / note-off / question */
export function pixelIcon(name) {
  if (ICON_CACHE.has(name)) return ICON_CACHE.get(name);
  const rows = UI_12[name];
  if (!rows) return '';
  const markup = svgWrap(rowsToRects(pad12to16(rows), PALETTE), 'vg-px-icon');
  ICON_CACHE.set(name, markup);
  return markup;
}

/** 未解锁图鉴：像素问号剪影 */
export function questionArt() {
  return pixelIcon('question');
}

/** 像素垃圾桶 SVG：桶盖与桶身分组，供 CSS 做开盖 / 抖动 / 吸入动画 */
export function binSVG({ gold = false, eyes = 'closed', className = 'vg-px-bin' } = {}) {
  const rows = binRows(eyes);
  const pal = BIN_PALETTES[gold ? 'gold' : 'default'];
  const lid = rowsToRects(rows.slice(0, 7), pal);
  const body = rowsToRects(rows.slice(7), pal, 0, 7);
  return `<svg class="${className}" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><g class="vg-bin-lid">${lid}</g><g class="vg-bin-body">${body}</g></svg>`;
}

export const BIN_MARKUP = binSVG();
