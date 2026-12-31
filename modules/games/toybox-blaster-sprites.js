/* ==========================================================================
   TOYBOX_BLASTER.EXE — 像素美术工坊
   Every sprite is authored in code on a tiny integer pixel grid and baked to
   offscreen canvases at mount. No external images, no gradients, no emoji.
   ========================================================================== */

export const PALETTE = Object.freeze({
  o: '#3B2A2A', // warm deep brown outline
  n: '#24324A', // deep navy outline
  c: '#FFF8E8', // cream white
  w: '#FFFFFF', // highlight white
  g: '#DCEFE2', // tablecloth mint (low saturation)
  k: '#F3E7CF', // tablecloth cream (low saturation)
  l: '#E8C9A0', // light wood
  m: '#B98A63', // wood shadow
  y: '#FFE066', // lemon yellow
  a: '#F2A93B', // deep amber
  p: '#FF9F43', // caramel orange
  d: '#C96A2C', // deep caramel
  f: '#FFB3C1', // peach pink
  q: '#F0608A', // berry pink
  e: '#B83E58', // deep berry red
  x: '#FF5D6C', // strawberry red
  u: '#B07CE8', // berry purple
  v: '#7248B8', // deep purple
  h: '#B8F2D8', // pale mint
  i: '#7BE0B8', // mint green
  j: '#3AA985', // deep mint
  s: '#C8F0FF', // pale sky
  b: '#6ECBFF', // sky blue
  t: '#2F8FC7' // deep sky
});

export const CARD_ICON_MAPS = Object.freeze({
  cake: [
    '...xx...',
    '..xxxx..',
    '.qqqqqq.',
    '.cccccc.',
    '.ffffff.',
    '.xxxxxx.',
    '.paaaap.',
    '..oooo..'
  ],
  bean: [
    '..oooo..',
    '.ohhhbo.',
    'ohbwbbbo',
    'obbwbbto',
    'obbbbbto',
    '.otttto.',
    '..oooo..',
    '........'
  ],
  bolt: [
    '....y...',
    '...yy...',
    '..yyy...',
    '.yyyyyy.',
    '...yy...',
    '..yy....',
    '.yy.....',
    '........'
  ],
  star: [
    '...y....',
    '..yyy...',
    'yyyyyyy.',
    '.yyyyy..',
    '..yyy...',
    '.yy.yy..',
    '........',
    '........'
  ],
  shoe: [
    '........',
    '..oooo..',
    '.ohhhho.',
    '.ohbbho.',
    '.obbbbo.',
    'obbbbbbo',
    'oooooooo',
    '........'
  ],
  pudding: [
    '..xx....',
    '.xxxx...',
    '.oooooo.',
    '.yaaaay.',
    'oyaayyyo',
    'oyyyyyyo',
    '.oooooo.',
    '........'
  ],
  magnet: [
    '.ooo..oo',
    'ohho..ho',
    'ohho..ho',
    'ohho..ho',
    '.ohh..h.',
    '..ohhho.',
    '...ooo..',
    '........'
  ],
  mag: [
    '.oooooo.',
    '.obbbbo.',
    '.obwwbo.',
    '.obbbbo.',
    '.obbbbo.',
    '.otttto.',
    '.oooooo.',
    '........'
  ],
  reload: [
    '..oooo..',
    '.obbybo.',
    'obboobbo',
    'obo..obo',
    'obo..obo',
    'obboobbo',
    '.obbybo.',
    '..oooo..'
  ],
  candy: [
    'o......o',
    'oo....oo',
    'oqqqqqqo',
    'oqfwfqeo',
    'oqffffeo',
    'oqqqqqqo',
    'oo....oo',
    'o......o'
  ],
  twin: [
    '........',
    '.bb..bb.',
    'bhbbhbbh',
    'bhbbhbbh',
    '.bb..bb.',
    '.tt..tt.',
    '.oo..oo.',
    '........'
  ],
  pierce: [
    '...y....',
    '..yyy...',
    '.yyyyy..',
    'yyyyyyy.',
    '.yyyyy..',
    '..yyy...',
    '...y....',
    '...o....'
  ],
  bounce: [
    '.bb.....',
    'b..b....',
    'b...b...',
    '.....b..',
    '....bpb.',
    '....bbb.',
    '...b....',
    '........'
  ],
  double: [
    '........',
    'bbbbbbbb',
    'hbhbhbhb',
    '........',
    '........',
    'pppppppp',
    'apapapap',
    '........'
  ],
  ghost: [
    '..oooo..',
    '.ohhhho.',
    'ohwhwhho',
    'ohwhwhho',
    'ohhhhhho',
    'ohhhhho.',
    'ohohhoho',
    '.o.o.o.o'
  ],
  clover: [
    '..ii.ii.',
    '.iiiiiii',
    '.iiiiiii',
    '..iiii..',
    '...jj...',
    '..jjjj..',
    '...jj...',
    '...jj...'
  ],
  armor: [
    'oooooooo',
    'obbbbbo.',
    'obhhhbbo',
    'obhbbhbo',
    'obbbbbo.',
    '.obbbbo.',
    '..obbo..',
    '...oo...'
  ],
  angel: [
    '..yyyy..',
    '.ywwwwy.',
    '..yffy..',
    'y.yyyy.y',
    'yy.yy.yy',
    '.y.yy.y.',
    '..y..y..',
    '.yy..yy.'
  ],
  demon: [
    'x......x',
    'xx....xx',
    '.xxxxxx.',
    '.xwxxwx.',
    '.xxxxxx.',
    '..xwwx..',
    '..xx.x..',
    '.xx..xx.'
  ],
  toxic: [
    '...uu...',
    '..uuuu..',
    '.uuvvuu.',
    'uuvvvvuu',
    'uvivvivu',
    'uvvvvvvu',
    '.uvvvvu.',
    '..uuuu..'
  ],
  zap: [
    '....oyy.',
    '...oyyw.',
    '..oyyy..',
    '.oyyyy..',
    '..oyyy..',
    '...oyy..',
    '..oyy...',
    '..oy....'
  ],
  frost: [
    '...bb...',
    '.b.bb.b.',
    '.bbbbbb.',
    '..bbbb..',
    '.bbbbbb.',
    '.b.bb.b.',
    '...bb...',
    '...bb...'
  ],
  blaze: [
    '...x....',
    '..xx....',
    '..xxx.y.',
    '.xxxxxy.',
    '.xxyxxy.',
    'xxxxyxxx',
    'xxxyyyxx',
    '.xxxxxx.'
  ],
  rainbow: [
    'xxxxxxx.',
    'xxxyyy..',
    'xxyyybbb',
    '.xyybbii',
    '.yybiiuu',
    '..ybiuu.',
    '..biuu..',
    '...uu...'
  ],
  harmony: [
    '.yy..bb.',
    'yyy..bbb',
    'yww..wwb',
    '.yy..bb.',
    '..o..o..',
    '.oyyyyo.',
    '..o..oo.',
    '.uu..uu.'
  ],
  kindling: [
    '...yy...',
    '..yyy...',
    '.yyoy...',
    '.oyyo...',
    '..oo....',
    '..o.....',
    '.oo.....',
    'oo......'
  ]
});

const GLYPHS = Object.freeze({
  'A': ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  'B': ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  'C': ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  'D': ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  'E': ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  'F': ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  'G': ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.####'],
  'H': ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  'I': ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  'J': ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  'K': ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  'L': ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  'M': ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  'N': ['#...#', '##..#', '#.#.#', '#.#.#', '#..##', '#...#', '#...#'],
  'O': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'P': ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  'Q': ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  'R': ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  'S': ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  'T': ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  'U': ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'V': ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  'W': ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  'X': ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  'Y': ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  'Z': ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
  ',': ['.....', '.....', '.....', '.....', '.....', '..#..', '.#...'],
  ':': ['.....', '..#..', '..#..', '.....', '..#..', '..#..', '.....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['#..#.', '#..#.', '#..#.', '#####', '...#.', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  'x': ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '.....'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
});

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function ctx2d(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

function hex(key) {
  return PALETTE[key] || key;
}

function px(ctx, x, y, key) {
  if (!key || key === '.') return;
  ctx.fillStyle = hex(key);
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function rect(ctx, x, y, w, h, key) {
  if (!key || key === '.') return;
  ctx.fillStyle = hex(key);
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function ellipse(ctx, cx, cy, rx, ry, key) {
  if (!key || key === '.') return;
  ctx.fillStyle = hex(key);
  const minX = Math.floor(cx - rx - 1);
  const maxX = Math.ceil(cx + rx + 1);
  const minY = Math.floor(cy - ry - 1);
  const maxY = Math.ceil(cy + ry + 1);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

function line(ctx, x0, y0, x1, y1, key) {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const tx = Math.round(x1);
  const ty = Math.round(y1);
  const dx = Math.abs(tx - x);
  const dy = Math.abs(ty - y);
  const sx = x < tx ? 1 : -1;
  const sy = y < ty ? 1 : -1;
  let err = dx - dy;
  for (let i = 0; i < 128; i += 1) {
    px(ctx, x, y, key);
    if (x === tx && y === ty) break;
    const e2 = err * 2;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

function flashCanvas(source) {
  const out = makeCanvas(source.width, source.height);
  const ctx = ctx2d(out);
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0) {
      data[i] = 255;
      data[i + 1] = 248;
      data[i + 2] = 232;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/* ---------------------------- Player ------------------------------------ */

function paintPlayer(variant = 'idle', frame = 0) {
  const canvas = makeCanvas(16, 18);
  const ctx = ctx2d(canvas);
  const bob = variant === 'idle' ? frame : 0;
  const headY = 7 + (variant === 'run' && frame % 2 ? 0 : 0);
  const bodyY = 9 + bob;

  // Tiny mint cap / ears behind head
  ellipse(ctx, 4.5, 4.2, 2.2, 2.2, 'o');
  ellipse(ctx, 11.5, 4.2, 2.2, 2.2, 'o');
  ellipse(ctx, 4.5, 4.2, 1.3, 1.3, 'c');
  ellipse(ctx, 11.5, 4.2, 1.3, 1.3, 'c');

  // Scarf tail + shoes (behind body)
  if (variant === 'run') {
    const tail = frame % 2 ? 0 : 1;
    rect(ctx, 2 + tail, 9, 3, 2, 'o');
    rect(ctx, 3 + tail, 9, 2, 1, 'q');
  }
  const step = variant === 'run' ? [0, 1, 0, -1][frame] || 0 : 0;
  rect(ctx, 4 - step, 15, 3, 2, 'o');
  rect(ctx, 9 + step, 15, 3, 2, 'o');
  rect(ctx, 4 - step, 15, 2, 1, 'p');
  rect(ctx, 10 + step, 15, 2, 1, 'p');

  // Body: mint overalls with cream sleeves
  rect(ctx, 4, bodyY + 1, 8, 6, 'o');
  rect(ctx, 5, bodyY + 1, 6, 5, 'i');
  rect(ctx, 5, bodyY + 2, 6, 1, 'h');
  rect(ctx, 5, bodyY + 4, 6, 2, 'j');
  rect(ctx, 7, bodyY + 2, 2, 1, 'y');
  px(ctx, 7, bodyY + 3, 'y');
  px(ctx, 9, bodyY + 3, 'y');
  // sleeves / arms
  rect(ctx, 3, bodyY + 1, 2, 3, 'o');
  rect(ctx, 3, bodyY + 1, 1, 2, 'c');
  rect(ctx, 11, bodyY + 1, 2, 3, 'o');
  rect(ctx, 12, bodyY + 1, 1, 2, 'c');
  if (variant === 'reload') {
    const lift = frame === 0 ? 0 : -1;
    rect(ctx, 3, bodyY, 2, 2, 'c');
    rect(ctx, 11, bodyY + lift, 2, 2, 'c');
  }

  // Scarf band
  rect(ctx, 4, bodyY - 1, 8, 2, 'o');
  rect(ctx, 5, bodyY - 1, 6, 1, 'q');
  px(ctx, 10, bodyY, 'f');

  // Head
  ellipse(ctx, 8, headY + bob, 5.6, 5.1, 'o');
  ellipse(ctx, 8, headY + bob, 4.6, 4.1, 'c');
  // soft cheek/hair shading
  px(ctx, 4, headY + 1 + bob, 'l');
  px(ctx, 11, headY + 1 + bob, 'l');
  px(ctx, 7, headY + 2 + bob, 'w');

  // Eyes + highlights
  const eyeY = headY - 1 + bob;
  if (variant === 'reload') {
    px(ctx, 6, eyeY + 1, 'o');
    px(ctx, 7, eyeY + 1, 'o');
    px(ctx, 10, eyeY + 1, 'o');
    px(ctx, 11, eyeY + 1, 'o');
  } else if (variant === 'hurt') {
    px(ctx, 6, eyeY, 'o'); px(ctx, 7, eyeY + 1, 'o'); px(ctx, 6, eyeY + 2, 'o');
    px(ctx, 10, eyeY, 'o'); px(ctx, 11, eyeY + 1, 'o'); px(ctx, 10, eyeY + 2, 'o');
  } else {
    rect(ctx, 6, eyeY, 1, 2, 'n');
    rect(ctx, 10, eyeY, 1, 2, 'n');
    px(ctx, 6, eyeY, 'w');
    px(ctx, 10, eyeY, 'w');
  }
  // blush + tiny mouth
  px(ctx, 4, eyeY + 2, 'f');
  px(ctx, 11, eyeY + 2, 'f');
  px(ctx, 8, eyeY + 2, variant === 'hurt' ? 'o' : 'e');

  if (variant === 'reload') {
    // little sparkle / sweat drop
    px(ctx, 14, 2 + frame, 'w');
    px(ctx, 13, 3 + frame, 'y');
  }
  return canvas;
}

/* ---------------------------- Gun --------------------------------------- */

function paintGun(kind = 'peashooter') {
  const canvas = makeCanvas(18, 16);
  const ctx = ctx2d(canvas);
  if (kind === 'lollipop-sniper') {
    // long slim lollipop sniper
    rect(ctx, 1, 7, 8, 5, 'o');
    rect(ctx, 2, 8, 7, 3, 'q');
    rect(ctx, 2, 8, 6, 1, 'f');
    rect(ctx, 8, 6, 9, 2, 'o');
    rect(ctx, 9, 6, 8, 1, 'b');
    rect(ctx, 16, 5, 2, 4, 'o');
    ellipse(ctx, 16.5, 7, 2.2, 2.4, 'o');
    ellipse(ctx, 16.5, 7, 1.4, 1.6, 'x');
    px(ctx, 16, 6, 'w');
    rect(ctx, 4, 12, 3, 3, 'o');
    rect(ctx, 5, 12, 1, 2, 'a');
    // tiny scope
    rect(ctx, 6, 4, 4, 3, 'o');
    rect(ctx, 7, 5, 3, 1, 's');
    return canvas;
  }
  if (kind === 'toffee-rifle') {
    // balanced caramel rifle with stock
    rect(ctx, 0, 6, 6, 5, 'o');
    rect(ctx, 1, 7, 4, 3, 'l');
    rect(ctx, 5, 5, 8, 7, 'o');
    rect(ctx, 6, 6, 6, 5, 'p');
    rect(ctx, 6, 6, 6, 1, 'y');
    rect(ctx, 6, 9, 6, 2, 'd');
    rect(ctx, 12, 5, 5, 5, 'o');
    rect(ctx, 13, 6, 3, 3, 'a');
    rect(ctx, 13, 6, 3, 1, 'y');
    ellipse(ctx, 16, 8, 1.4, 1.8, 'o');
    px(ctx, 16, 8, 'w');
    rect(ctx, 7, 12, 3, 3, 'o');
    rect(ctx, 7, 12, 2, 2, 'a');
    return canvas;
  }
  if (kind === 'bubble-shotgun') {
    // chunky twin-barrel bubble blaster
    rect(ctx, 0, 6, 6, 6, 'o');
    rect(ctx, 1, 7, 4, 4, 'p');
    rect(ctx, 5, 4, 7, 8, 'o');
    rect(ctx, 6, 5, 5, 6, 'b');
    rect(ctx, 6, 5, 5, 1, 's');
    rect(ctx, 6, 9, 5, 2, 't');
    rect(ctx, 12, 4, 5, 3, 'o');
    rect(ctx, 13, 5, 3, 1, 'h');
    rect(ctx, 12, 8, 5, 4, 'o');
    rect(ctx, 13, 9, 3, 2, 'p');
    ellipse(ctx, 16, 5.5, 1.2, 1.6, 'w');
    ellipse(ctx, 16, 9.5, 1.2, 1.6, 'w');
    rect(ctx, 6, 12, 3, 3, 'o');
    rect(ctx, 6, 12, 2, 2, 'a');
    return canvas;
  }
  if (kind === 'caramel-minigun') {
    // triple-barrel caramel minigun
    rect(ctx, 0, 6, 6, 6, 'o');
    rect(ctx, 1, 7, 4, 4, 'd');
    rect(ctx, 5, 5, 7, 7, 'o');
    rect(ctx, 6, 6, 5, 5, 'a');
    rect(ctx, 6, 6, 5, 1, 'y');
    rect(ctx, 11, 4, 6, 2, 'o');
    rect(ctx, 12, 4, 4, 1, 'y');
    rect(ctx, 11, 7, 6, 2, 'o');
    rect(ctx, 12, 7, 4, 1, 'a');
    rect(ctx, 11, 10, 6, 2, 'o');
    rect(ctx, 12, 10, 4, 1, 'y');
    rect(ctx, 6, 11, 4, 4, 'o');
    rect(ctx, 7, 11, 2, 3, 'd');
    return canvas;
  }
  if (kind === 'mint-laser') {
    // sleek mint beam carbine
    rect(ctx, 0, 6, 6, 5, 'o');
    rect(ctx, 1, 7, 4, 3, 'i');
    rect(ctx, 5, 5, 8, 6, 'o');
    rect(ctx, 6, 6, 6, 4, 'h');
    rect(ctx, 6, 6, 4, 1, 'w');
    rect(ctx, 12, 6, 6, 3, 'o');
    rect(ctx, 13, 7, 4, 1, 'j');
    rect(ctx, 15, 5, 2, 1, 'i');
    rect(ctx, 17, 6, 1, 3, 'w');
    rect(ctx, 7, 4, 4, 3, 'o');
    rect(ctx, 8, 5, 2, 1, 's');
    rect(ctx, 6, 11, 3, 3, 'o');
    rect(ctx, 7, 11, 1, 2, 'j');
    return canvas;
  }
  if (kind === 'gum-bubbler') {
    // fat bubble-gum launcher with a round pink muzzle
    rect(ctx, 0, 6, 7, 6, 'o');
    rect(ctx, 1, 7, 5, 4, 'v');
    rect(ctx, 6, 4, 7, 9, 'o');
    rect(ctx, 7, 5, 5, 7, 'p');
    rect(ctx, 7, 5, 4, 1, 'q');
    rect(ctx, 7, 9, 5, 2, 'd');
    rect(ctx, 12, 5, 4, 7, 'o');
    rect(ctx, 13, 6, 3, 5, 'q');
    ellipse(ctx, 16, 8, 2.4, 2.8, 'o');
    ellipse(ctx, 16, 8, 1.6, 2.0, 'p');
    px(ctx, 15, 7, 'w');
    rect(ctx, 4, 12, 3, 3, 'o');
    rect(ctx, 5, 12, 1, 2, 'a');
    return canvas;
  }
  if (kind === 'duck-homing') {
    // duck-shaped rubber launcher: chubby yellow body, orange beak muzzle
    rect(ctx, 1, 6, 8, 6, 'o');
    rect(ctx, 2, 7, 6, 4, 'y');
    rect(ctx, 2, 7, 5, 1, 'c');
    ellipse(ctx, 7, 4, 2.6, 2.4, 'o');
    ellipse(ctx, 7, 4, 1.8, 1.6, 'y');
    px(ctx, 6, 3, 'w'); px(ctx, 6, 4, 'o');
    rect(ctx, 9, 3, 3, 2, 'o');
    rect(ctx, 10, 3, 2, 1, 'a');
    rect(ctx, 10, 6, 6, 4, 'o');
    rect(ctx, 11, 7, 4, 2, 'p');
    rect(ctx, 15, 5, 2, 6, 'o');
    rect(ctx, 16, 6, 1, 4, 'b');
    rect(ctx, 4, 12, 3, 3, 'o');
    rect(ctx, 5, 12, 1, 2, 'a');
    return canvas;
  }
  // chubby default peashooter pointing right, pivot around (9, 8)
  rect(ctx, 1, 5, 10, 7, 'o');
  rect(ctx, 2, 6, 8, 5, 'p');
  rect(ctx, 2, 6, 7, 1, 'y');
  rect(ctx, 2, 9, 8, 2, 'd');
  rect(ctx, 4, 7, 2, 2, 'q');
  px(ctx, 5, 7, 'w');
  // sky barrel
  rect(ctx, 10, 5, 5, 5, 'o');
  rect(ctx, 11, 6, 3, 3, 'b');
  rect(ctx, 11, 6, 3, 1, 's');
  rect(ctx, 13, 6, 1, 3, 't');
  // mint bubble muzzle
  ellipse(ctx, 14, 8, 1.8, 2.2, 'o');
  ellipse(ctx, 14, 8, 1.1, 1.4, 'i');
  px(ctx, 14, 7, 'w');
  // grip
  rect(ctx, 4, 11, 4, 3, 'o');
  rect(ctx, 5, 11, 2, 2, 'a');
  return canvas;
}

function rotateSprite(source, angle) {
  const size = 24;
  const out = makeCanvas(size, size);
  const octx = ctx2d(out);
  const sctx = ctx2d(source);
  const sw = source.width;
  const sh = source.height;
  const data = sctx.getImageData(0, 0, sw, sh).data;
  const cx = size / 2;
  const cy = size / 2;
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const sx = Math.floor(dx * cos - dy * sin + sw / 2);
      const sy = Math.floor(dx * sin + dy * cos + sh / 2);
      if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
      const idx = (sy * sw + sx) * 4;
      if (data[idx + 3] < 10) continue;
      octx.fillStyle = `rgb(${data[idx]},${data[idx + 1]},${data[idx + 2]})`;
      octx.fillRect(x, y, 1, 1);
    }
  }
  return out;
}

/* ---------------------------- Spring soldier ---------------------------- */

function paintSpring(mode = 'idle', frame = 0) {
  const canvas = makeCanvas(16, 20);
  const ctx = ctx2d(canvas);
  let coilH = 6;
  let bodyY = 7;
  let rx = 5.2;
  let ry = 4.8;
  let armY = 9;
  if (mode === 'crouch') { coilH = 3; bodyY = 10; rx = 5.8; ry = 4.2; armY = 12; }
  if (mode === 'leap') { coilH = 8; bodyY = 6; rx = 4.7; ry = 5.6; armY = 7; }
  if (mode === 'land') { coilH = 2; bodyY = 12; rx = 6.0; ry = 3.8; armY = 13; }
  const wobble = frame % 2;

  // Coil: outline + yellow/amber zigzag stack
  const baseY = 18;
  const coilTop = baseY - coilH - 1;
  rect(ctx, 4, coilTop, 8, coilH, 'o');
  for (let i = 0; i < coilH; i += 1) {
    const y = coilTop + i;
    const key = i % 2 ? 'y' : 'a';
    const inset = i % 2 ? 1 : 2;
    rect(ctx, 4 + inset, y, 8 - inset * 2, 1, key);
  }
  if (coilH >= 5) {
    rect(ctx, 3, coilTop + 2, 10, 1, 'a');
    rect(ctx, 3, coilTop + 2, 1, 1, 'o');
    rect(ctx, 12, coilTop + 2, 1, 1, 'o');
  }
  // feet plate
  rect(ctx, 3, baseY, 10, 2, 'o');
  rect(ctx, 4, baseY, 8, 1, 'p');

  // Body (lemon doll) + outline
  ellipse(ctx, 8, bodyY, rx + 0.9, ry + 0.9, 'o');
  ellipse(ctx, 8, bodyY, rx, ry, 'y');
  // shade bottom
  rect(ctx, 5, Math.round(bodyY + ry - 1.6), 6, 1, 'a');
  px(ctx, 5, Math.round(bodyY - ry + 1.6), 'w');

  // Boxing gloves
  const gloveY = mode === 'leap' ? bodyY - 2 : armY;
  ellipse(ctx, 2.2, gloveY, 2.0, 2.0, 'o');
  ellipse(ctx, 2.2, gloveY, 1.2, 1.2, 'p');
  ellipse(ctx, 13.8, gloveY, 2.0, 2.0, 'o');
  ellipse(ctx, 13.8, gloveY, 1.2, 1.2, 'p');
  px(ctx, 2, gloveY - 1, 'y');
  px(ctx, 13, gloveY - 1, 'y');

  // Face
  const eyeY = Math.round(bodyY - 1);
  const eyeShift = mode === 'crouch' ? 0 : wobble;
  rect(ctx, 5, eyeY + eyeShift, 1, 2, 'n');
  rect(ctx, 10, eyeY + eyeShift, 1, 2, 'n');
  px(ctx, 5, eyeY + eyeShift, 'w');
  px(ctx, 10, eyeY + eyeShift, 'w');
  px(ctx, 4, eyeY + 2, 'f');
  px(ctx, 11, eyeY + 2, 'f');
  px(ctx, 8, eyeY + 2, mode === 'leap' ? 'e' : 'o');
  if (mode === 'crouch') {
    px(ctx, 3, 1 + wobble, 'w');
    px(ctx, 2, 2 + wobble, 'y');
  }
  return canvas;
}

/* ---------------------------- Balloon enemy ----------------------------- */

function paintBalloon(mode = 'float', frame = 0) {
  const canvas = makeCanvas(18, 24);
  const ctx = ctx2d(canvas);
  let rx = 6.2;
  let ry = 7.2;
  let cy = 10;
  if (mode === 'inflate') { rx = 6.9 + (frame ? 0.6 : 0); ry = 7.9 + (frame ? 0.5 : 0); cy = 10; }
  if (mode === 'shoot') { rx = 6.2; ry = 7.0; cy = 10; }

  // String (wiggles per frame)
  const sway = [0, 1, 0, -1][frame % 4] || 0;
  line(ctx, 9, cy + Math.round(ry) + 1, 9 + sway, 22, 'o');
  line(ctx, 8, cy + Math.round(ry), 8, cy + Math.round(ry) + 1, 'o');
  // Knot
  rect(ctx, 8, cy + Math.round(ry) + 1, 2, 2, 'o');
  px(ctx, 8, cy + Math.round(ry) + 1, 'q');

  // Balloon body
  ellipse(ctx, 9, cy, rx + 0.9, ry + 0.9, 'o');
  ellipse(ctx, 9, cy, rx, ry, 'q');
  // pink shade + highlight
  ellipse(ctx, 10.5, cy + 2.6, rx - 1.8, ry - 2.6, 'e');
  ellipse(ctx, 9.2, cy - 1.2, rx - 1.2, ry - 2.0, 'q');
  ellipse(ctx, 6.8, cy - 3.4, 1.8, 2.4, 'f');
  rect(ctx, 5, cy - 5, 2, 1, 'w');

  // Face
  const eyeY = cy - 1;
  rect(ctx, 6, eyeY, 1, 2, 'n');
  rect(ctx, 11, eyeY, 1, 2, 'n');
  px(ctx, 6, eyeY, 'w');
  px(ctx, 11, eyeY, 'w');
  px(ctx, 4, eyeY + 2, 'f');
  px(ctx, 13, eyeY + 2, 'f');
  if (mode === 'inflate' || mode === 'shoot') {
    rect(ctx, 8, eyeY + 2, 2, 2, 'v');
    px(ctx, 8, eyeY + 2, 'w');
  } else {
    px(ctx, 8, eyeY + 2, 'e');
    px(ctx, 9, eyeY + 2, 'e');
  }
  return canvas;
}

/* ---------------------- Extra enemy sprites ----------------------------- */

function paintCritter(type, frame = 0, mode = 'idle') {
  const canvas = makeCanvas(18, 20);
  const ctx = ctx2d(canvas);
  const blink = frame % 2 === 1;
  if (type === 'cannon') {
    // block cannon mounted on a toy crate: round barrel, chubby body
    rect(ctx, 2, 10, 14, 8, 'o');
    rect(ctx, 3, 11, 12, 6, 'p');
    rect(ctx, 3, 11, 12, 1, 'y');
    rect(ctx, 3, 15, 12, 2, 'd');
    rect(ctx, 6, 7, 6, 5, 'o');
    rect(ctx, 7, 8, 4, 3, 'b');
    px(ctx, 8, 8, 'w');
    rect(ctx, 4, 12, 2, 2, 'w'); // eyes
    rect(ctx, 11, 12, 2, 2, 'w');
    px(ctx, 4, 12, 'o'); px(ctx, 11, 12, 'o');
    if (mode === 'wind' || blink) {
      rect(ctx, 7, 4, 4, 3, 'o');
      rect(ctx, 8, 5, 2, 1, 'y');
      px(ctx, 12, 6, 'y'); px(ctx, 14, 4, 'x');
    } else {
      rect(ctx, 7, 6, 4, 2, 'o');
      rect(ctx, 8, 6, 2, 1, 'c');
    }
    rect(ctx, 1, 16, 2, 2, 'o'); rect(ctx, 15, 16, 2, 2, 'o');
    return canvas;
  }
  if (type === 'bouncer') {
    // springy gumdrop ball
    ellipse(ctx, 9, 10, 6.2, 6.2, 'o');
    ellipse(ctx, 9, 10, 5.2, 5.2, 'b');
    ellipse(ctx, 8, 8, 2.4, 1.8, 's');
    rect(ctx, 6, 9, 2, 2, 'w'); rect(ctx, 11, 9, 2, 2, 'w');
    px(ctx, 6, 9, 'o'); px(ctx, 11, 9, 'o');
    rect(ctx, 8, 13, 3, 1, 'e');
    rect(ctx, 2, 16, 3, 2, 'o'); rect(ctx, 13, 16, 3, 2, 'o');
    if (blink) { px(ctx, 3, 4, 'y'); px(ctx, 15, 5, 'y'); }
    return canvas;
  }
  if (type === 'laser') {
    // little spinning-top bot with a bright lens
    ellipse(ctx, 9, 11, 6.4, 5.2, 'o');
    ellipse(ctx, 9, 11, 5.2, 4.2, 'u');
    rect(ctx, 5, 5, 8, 5, 'o');
    rect(ctx, 6, 6, 6, 3, 'v');
    rect(ctx, 7, 7, 4, 2, mode === 'wind' ? 'x' : (mode === 'fire' ? 'w' : 'b'));
    px(ctx, 8, 7, 'w');
    rect(ctx, 2, 14, 3, 2, 'o'); rect(ctx, 13, 14, 3, 2, 'o');
    if (blink) { px(ctx, 4, 3, 'y'); px(ctx, 14, 2, 'y'); }
    return canvas;
  }
  if (type === 'mummy') {
    // wooden puppet wrapped in bandage
    rect(ctx, 4, 3, 10, 8, 'o');
    rect(ctx, 5, 4, 8, 6, 'c');
    rect(ctx, 5, 6, 8, 1, 'l');
    rect(ctx, 6, 5, 2, 2, 'w'); rect(ctx, 10, 5, 2, 2, 'w');
    px(ctx, 6, 5, 'o'); px(ctx, 10, 5, 'o');
    rect(ctx, 4, 11, 10, 6, 'o');
    rect(ctx, 5, 12, 8, 4, 'f');
    rect(ctx, 6, 13, 6, 1, 'c');
    rect(ctx, 7, 15, 4, 1, 'e');
    rect(ctx, 2, 12, 3, 3, 'o'); rect(ctx, 13, 12, 3, 3, 'o');
    px(ctx, 2, 12, 'p'); px(ctx, 13, 12, 'p');
    rect(ctx, 5, 17, 3, 2, 'o'); rect(ctx, 10, 17, 3, 2, 'o');
    if (mode === 'reviving' || blink) { px(ctx, 9, 2, 'u'); px(ctx, 7, 1, 'u'); }
    return canvas;
  }
  if (type === 'shielder') {
    // frosting priest with a halo shield ring
    ellipse(ctx, 9, 10, 6.2, 5.8, 'o');
    ellipse(ctx, 9, 10, 5.2, 4.8, 's');
    rect(ctx, 5, 4, 8, 4, 'o');
    rect(ctx, 6, 5, 6, 2, 'b');
    px(ctx, 7, 6, 'w'); px(ctx, 10, 6, 'w');
    rect(ctx, 4, 12, 10, 3, 'o');
    rect(ctx, 5, 12, 8, 2, 'h');
    rect(ctx, 2, 8, 2, 5, 'o'); rect(ctx, 14, 8, 2, 5, 'o');
    px(ctx, 2, 8, 'y'); px(ctx, 14, 8, 'y');
    if (blink) { rect(ctx, 3, 3, 2, 2, 'y'); rect(ctx, 13, 3, 2, 2, 'y'); }
    return canvas;
  }
  if (type === 'slingshot') {
    // rubber-band slingshot soldier
    rect(ctx, 3, 9, 12, 8, 'o');
    rect(ctx, 4, 10, 10, 6, 'h');
    rect(ctx, 5, 11, 8, 1, 'c');
    rect(ctx, 4, 3, 2, 8, 'o'); rect(ctx, 12, 3, 2, 8, 'o');
    rect(ctx, 5, 4, 2, 6, 'a'); rect(ctx, 11, 4, 2, 6, 'a');
    rect(ctx, 5, 4, 8, 2, 'x');
    rect(ctx, 6, 13, 2, 2, 'w'); rect(ctx, 10, 13, 2, 2, 'w');
    px(ctx, 6, 13, 'o'); px(ctx, 10, 13, 'o');
    if (mode === 'wind' || blink) { rect(ctx, 7, 6, 4, 4, 'o'); rect(ctx, 8, 7, 2, 2, 'y'); }
    rect(ctx, 2, 18, 3, 2, 'o'); rect(ctx, 13, 18, 3, 2, 'o');
    return canvas;
  }
  if (type === 'battery') {
    // leaky battery with lightning spark
    rect(ctx, 5, 4, 8, 14, 'o');
    rect(ctx, 6, 5, 6, 12, 'h');
    rect(ctx, 6, 5, 6, 3, 'i');
    rect(ctx, 7, 2, 4, 2, 'o'); rect(ctx, 8, 2, 2, 2, 'a');
    rect(ctx, 7, 9, 2, 2, 'w'); rect(ctx, 10, 9, 2, 2, 'w');
    px(ctx, 7, 9, 'o'); px(ctx, 10, 9, 'o');
    rect(ctx, 8, 12, 3, 1, 'e');
    rect(ctx, 2, 8, 2, 2, 'y'); rect(ctx, 14, 12, 2, 2, 'y');
    if (blink) { px(ctx, 3, 4, 'w'); px(ctx, 15, 6, 'w'); px(ctx, 1, 13, 'y'); }
    return canvas;
  }
  if (type === 'bubblecrab') {
    // bubble-blowing crab
    ellipse(ctx, 9, 12, 7, 4.8, 'o');
    ellipse(ctx, 9, 12, 6, 3.8, 'x');
    ellipse(ctx, 9, 8, 4.2, 3.2, 'o');
    ellipse(ctx, 9, 8, 3.2, 2.2, 'q');
    rect(ctx, 7, 7, 2, 2, 'w'); rect(ctx, 10, 7, 2, 2, 'w');
    px(ctx, 7, 8, 'o'); px(ctx, 10, 8, 'o');
    rect(ctx, 1, 9, 3, 3, 'o'); rect(ctx, 14, 9, 3, 3, 'o');
    px(ctx, 1, 9, 'x'); px(ctx, 16, 9, 'x');
    rect(ctx, 3, 16, 2, 2, 'o'); rect(ctx, 7, 17, 2, 2, 'o'); rect(ctx, 11, 17, 2, 2, 'o'); rect(ctx, 14, 16, 2, 2, 'o');
    if (mode === 'wind' || blink) { ellipse(ctx, 9, 3, 2.2, 2.0, 'b'); px(ctx, 8, 2, 'w'); }
    return canvas;
  }
  if (type === 'spiky') {
    // spiky plush ball
    ellipse(ctx, 9, 10, 5.8, 5.8, 'o');
    ellipse(ctx, 9, 10, 4.7, 4.7, mode === 'curl' ? 'v' : 'u');
    if (mode === 'curl') {
      rect(ctx, 8, 1, 2, 4, 'o'); rect(ctx, 8, 15, 2, 4, 'o');
      rect(ctx, 1, 9, 4, 2, 'o'); rect(ctx, 13, 9, 4, 2, 'o');
      rect(ctx, 3, 3, 2, 3, 'o'); rect(ctx, 13, 3, 2, 3, 'o');
      rect(ctx, 3, 14, 2, 3, 'o'); rect(ctx, 13, 14, 2, 3, 'o');
      px(ctx, 8, 2, 'y'); px(ctx, 14, 8, 'y');
    } else {
      rect(ctx, 6, 8, 2, 2, 'w'); rect(ctx, 11, 8, 2, 2, 'w');
      px(ctx, 6, 9, 'o'); px(ctx, 11, 9, 'o');
      rect(ctx, 8, 12, 3, 1, 'e');
    }
    return canvas;
  }
  if (type === 'gacha') {
    // capsule vending machine monster
    rect(ctx, 2, 3, 14, 16, 'o');
    rect(ctx, 3, 4, 12, 14, 'x');
    rect(ctx, 4, 5, 10, 4, 's');
    rect(ctx, 5, 6, 8, 2, 'w');
    rect(ctx, 4, 10, 10, 6, 'c');
    rect(ctx, 5, 11, 2, 2, 'w'); rect(ctx, 11, 11, 2, 2, 'w');
    px(ctx, 5, 12, 'o'); px(ctx, 11, 12, 'o');
    rect(ctx, 7, 14, 4, 1, 'e');
    rect(ctx, 14, 12, 2, 4, 'a');
    rect(ctx, 1, 18, 3, 2, 'o'); rect(ctx, 14, 18, 3, 2, 'o');
    if (blink || mode === 'wind') { ellipse(ctx, 9, 2, 2.6, 2.0, 'o'); ellipse(ctx, 9, 2, 1.8, 1.3, blink ? 'y' : 'p'); }
    return canvas;
  }
  if (type === 'clown') {
    // little jack-in-the-box clown
    rect(ctx, 3, 12, 12, 7, 'o');
    rect(ctx, 4, 13, 10, 5, 'b');
    rect(ctx, 4, 13, 10, 1, 's');
    ellipse(ctx, 9, 8, 5, 4.8, 'o');
    ellipse(ctx, 9, 8, 4, 3.8, 'c');
    rect(ctx, 5, 3, 3, 3, 'o'); rect(ctx, 10, 3, 3, 3, 'o');
    px(ctx, 5, 4, 'b'); px(ctx, 11, 4, 'b');
    rect(ctx, 6, 7, 2, 2, 'w'); rect(ctx, 10, 7, 2, 2, 'w');
    px(ctx, 6, 8, 'o'); px(ctx, 10, 8, 'o');
    rect(ctx, 8, 9, 2, 2, 'x');
    rect(ctx, 6, 11, 6, 1, 'x');
    if (blink) { px(ctx, 2, 7, 'y'); px(ctx, 15, 9, 'u'); }
    return canvas;
  }
  // blinker: little purple ghost
  ellipse(ctx, 9, 9, 5.6, 6.2, 'o');
  ellipse(ctx, 9, 9, 4.6, 5.2, 'u');
  rect(ctx, 6, 7, 2, 2, 'w'); rect(ctx, 11, 7, 2, 2, 'w');
  px(ctx, 6, 8, 'o'); px(ctx, 11, 8, 'o');
  rect(ctx, 8, 12, 3, 1, 'v');
  rect(ctx, 4, 14, 2, 3, 'o'); rect(ctx, 8, 14, 2, 3, 'o'); rect(ctx, 12, 14, 2, 3, 'o');
  px(ctx, 4, 14, 'u'); px(ctx, 12, 14, 'u');
  if (blink) { px(ctx, 2, 4, 'w'); px(ctx, 16, 6, 'w'); }
  return canvas;
}

/* ---------------------------- Pickups ----------------------------------- */

function paintPickup(kind) {
  const canvas = makeCanvas(12, 12);
  const ctx = ctx2d(canvas);
  if (kind === 'strawberry') {
    ellipse(ctx, 6, 7, 4.4, 4.4, 'o');
    ellipse(ctx, 6, 7, 3.5, 3.5, 'x');
    rect(ctx, 4, 3, 4, 2, 'o');
    rect(ctx, 4, 3, 1, 1, 'i');
    rect(ctx, 7, 3, 1, 1, 'i');
    rect(ctx, 5, 2, 2, 1, 'o');
    px(ctx, 5, 3, 'j');
    px(ctx, 8, 3, 'j');
    px(ctx, 4, 6, 'w');
    px(ctx, 7, 7, 'y');
    px(ctx, 5, 8, 'y');
    px(ctx, 8, 5, 'w');
    px(ctx, 6, 9, 'e');
    px(ctx, 3, 6, 'e');
  } else if (kind === 'candy') {
    // wrappers + round candy
    rect(ctx, 1, 5, 2, 3, 'o');
    rect(ctx, 9, 5, 2, 3, 'o');
    px(ctx, 2, 6, 'b');
    px(ctx, 9, 6, 'i');
    px(ctx, 1, 4, 'b');
    px(ctx, 10, 4, 'h');
    px(ctx, 1, 8, 't');
    px(ctx, 10, 8, 'j');
    ellipse(ctx, 6, 6, 3.4, 3.4, 'o');
    ellipse(ctx, 6, 6, 2.6, 2.6, 'q');
    rect(ctx, 4, 5, 2, 1, 'f');
    px(ctx, 5, 5, 'w');
    px(ctx, 7, 7, 'u');
    px(ctx, 6, 8, 'u');
  } else if (kind === 'shield') {
    // milk-cap shield drop
    ellipse(ctx, 6, 6, 4.6, 4.8, 'o');
    ellipse(ctx, 6, 6, 3.6, 3.8, 's');
    rect(ctx, 4, 3, 4, 2, 'w');
    px(ctx, 6, 5, 'b'); px(ctx, 5, 6, 'b'); px(ctx, 7, 6, 'b');
    px(ctx, 6, 7, 'b'); px(ctx, 4, 5, 'w');
  } else {
    // pudding cup
    rect(ctx, 2, 6, 8, 4, 'o');
    rect(ctx, 3, 6, 6, 3, 'y');
    rect(ctx, 4, 8, 4, 1, 'a');
    rect(ctx, 2, 4, 8, 2, 'o');
    rect(ctx, 3, 4, 6, 1, 'p');
    rect(ctx, 4, 3, 4, 1, 'o');
    rect(ctx, 5, 3, 2, 1, 'x');
    px(ctx, 4, 6, 'w');
    px(ctx, 5, 7, 'w');
  }
  return canvas;
}

/* ---------------------------- Background -------------------------------- */

export function paintBackground(H = 207) {
  const W = 368;
  const canvas = makeCanvas(W, H);
  const ctx = ctx2d(canvas);

  // Wooden table frame
  rect(ctx, 0, 0, W, H, 'l');
  for (let y = 4; y < H; y += 13) {
    rect(ctx, 0, y, W, 1, 'm');
    for (let x = 18 + ((y * 7) % 53); x < W; x += 97) {
      rect(ctx, x, y - 2, 12, 1, 'm');
      px(ctx, x + 5, y + 2, 'm');
    }
  }
  // table frame outline + inner lip
  ctx.fillStyle = hex('o');
  ctx.fillRect(0, 0, W, 1); ctx.fillRect(0, H - 1, W, 1);
  ctx.fillRect(0, 0, 1, H); ctx.fillRect(W - 1, 0, 1, H);
  ctx.fillStyle = hex('m');
  ctx.fillRect(6, 6, W - 12, 1); ctx.fillRect(6, H - 7, W - 12, 1);
  ctx.fillRect(6, 6, 1, H - 12); ctx.fillRect(W - 7, 6, 1, H - 12);

  // Tablecloth checkerboard (low saturation)
  rect(ctx, 8, 8, W - 16, H - 16, 'k');
  for (let y = 8; y < H - 8; y += 16) {
    for (let x = 8; x < W - 8; x += 16) {
      const col = ((x - 8) / 16 + (y - 8) / 16) % 2;
      if (col === 1) rect(ctx, x, Math.min(y, H - 24), 15, Math.min(15, H - 16 - y), 'g');
    }
  }
  ctx.fillStyle = hex('m');
  ctx.fillRect(8, 8, W - 16, 1); ctx.fillRect(8, H - 9, W - 16, 1);
  ctx.fillRect(8, 8, 1, H - 16); ctx.fillRect(W - 9, 8, 1, H - 16);

  // Scattered tiny low-contrast sugar dots (decor, non-colliding)
  const dots = [[28, 78], [340, 132], [118, 22], [232, 176], [22, 166], [330, 28], [90, 226], [294, 252], [176, 292], [336, 296], [36, 286]]
    .filter(([, y]) => y < H - 10);
  for (const [x, y] of dots) {
    px(ctx, x, y, 'h');
    px(ctx, x + 2, y + 1, 'k');
  }
  return canvas;
}

function paintShadow(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(59,42,42,0.22)';
  ctx.fillRect(x + 2, y + h, w - 2, 2);
  ctx.fillRect(x + 3, y + h + 2, w - 5, 1);
}

function paintGift(ctx, x, y, w, h) {
  paintShadow(ctx, x, y, w, h);
  rect(ctx, x, y, w, h, 'o');
  rect(ctx, x + 1, y + 1, w - 2, h - 2, 'q');
  rect(ctx, x + 1, y + 1, w - 2, 2, 'f');
  rect(ctx, x + 1, y + h - 3, w - 2, 2, 'e');
  // ribbon cross
  rect(ctx, x + 10, y + 1, 4, h - 2, 'y');
  rect(ctx, x + 1, y + 7, w - 2, 3, 'y');
  rect(ctx, x + 10, y + 7, 4, 3, 'a');
  rect(ctx, x + 1, y + 7, w - 2, 1, 'a');
  // bow
  ellipse(ctx, x + 8, y - 1, 2.8, 2.2, 'o');
  ellipse(ctx, x + 16, y - 1, 2.8, 2.2, 'o');
  ellipse(ctx, x + 8, y - 1, 1.8, 1.3, 'y');
  ellipse(ctx, x + 16, y - 1, 1.8, 1.3, 'y');
  rect(ctx, x + 10, y - 2, 4, 3, 'a');
  px(ctx, x + 4, y + 3, 'w');
  px(ctx, x + 18, y + 11, 'w');
}

function paintBlocks(ctx, x, y, w, h) {
  paintShadow(ctx, x, y, w, h);
  // bottom block (sky blue)
  rect(ctx, x, y + 11, w, 11, 'o');
  rect(ctx, x + 1, y + 12, w - 2, 9, 'b');
  rect(ctx, x + 1, y + 12, w - 2, 2, 's');
  rect(ctx, x + 1, y + 19, w - 2, 2, 't');
  // top block (lemon)
  rect(ctx, x + 2, y, w - 4, 11, 'o');
  rect(ctx, x + 3, y + 1, w - 6, 9, 'y');
  rect(ctx, x + 3, y + 1, w - 6, 2, 'w');
  rect(ctx, x + 3, y + 8, w - 6, 2, 'a');
  // studs
  rect(ctx, x + 4, y - 1, 3, 2, 'o');
  rect(ctx, x + 5, y - 1, 2, 1, 'y');
  rect(ctx, x + 13, y - 1, 3, 2, 'o');
  rect(ctx, x + 14, y - 1, 2, 1, 'y');
  // cute face on bottom block
  px(ctx, x + 6, y + 15, 'n');
  px(ctx, x + 13, y + 15, 'n');
  px(ctx, x + 6, y + 15, 'w');
  px(ctx, x + 13, y + 15, 'w');
  px(ctx, x + 9, y + 17, 'n');
  px(ctx, x + 10, y + 17, 'n');
  px(ctx, x + 4, y + 17, 'f');
  px(ctx, x + 15, y + 17, 'f');
}

function paintToyBox(ctx, x, y, w, h) {
  paintShadow(ctx, x, y, w, h);
  rect(ctx, x, y, w, h, 'o');
  rect(ctx, x + 1, y + 1, w - 2, h - 2, 'l');
  rect(ctx, x + 1, y + 1, w - 2, 3, 'm');
  rect(ctx, x + 1, y + 4, w - 2, 1, 'o');
  // vertical plank lines
  rect(ctx, x + 9, y + 5, 1, h - 6, 'm');
  rect(ctx, x + 22, y + 5, 1, h - 6, 'm');
  // label with star
  rect(ctx, x + 11, y + 7, 10, 8, 'o');
  rect(ctx, x + 12, y + 8, 8, 6, 'i');
  rect(ctx, x + 16, y + 8, 1, 5, 'y');
  rect(ctx, x + 14, y + 10, 5, 1, 'y');
  px(ctx, x + 13, y + 8, 'w');
  // side handles
  rect(ctx, x - 1, y + 7, 2, 4, 'o');
  rect(ctx, x + w - 1, y + 7, 2, 4, 'o');
  rect(ctx, x + 2, y + 7, 2, 1, 'y');
  rect(ctx, x + w - 4, y + 7, 2, 1, 'y');
}

/* ---------------------------- Slime / slimelet -------------------------- */

function paintSlime(mode = 'idle', frame = 0, mini = false) {
  const size = mini ? 12 : 16;
  const canvas = makeCanvas(size, size);
  const ctx = ctx2d(canvas);
  const cx = size / 2;
  const baseY = size - 2;
  const squash = mode === 'squash' ? 1 : (frame % 2 ? 0.4 : 0);
  const rx = (mini ? 4.2 : 5.6) + squash;
  const ry = (mini ? 3.0 : 4.0) - squash * 0.5;
  const cy = baseY - ry;
  // caramel pudding body + cream top
  ellipse(ctx, cx, cy, rx + 0.9, ry + 0.9, 'o');
  ellipse(ctx, cx, cy, rx, ry, 'y');
  ellipse(ctx, cx, cy + ry * 0.45, rx - 1.2, ry * 0.55, 'a');
  // caramel cap
  rect(ctx, Math.round(cx - rx + 1), Math.round(cy - ry), Math.round(rx * 2 - 2), 2, 'p');
  px(ctx, Math.round(cx - rx + 2), Math.round(cy - ry + 1), 'w');
  // eyes
  const ey = Math.round(cy - 0.5);
  rect(ctx, Math.round(cx - 2), ey, 1, 2, 'n');
  rect(ctx, Math.round(cx + 1), ey, 1, 2, 'n');
  px(ctx, Math.round(cx - 2), ey, 'w');
  px(ctx, Math.round(cx + 1), ey, 'w');
  px(ctx, Math.round(cx - 3), ey + 2, 'f');
  px(ctx, Math.round(cx + 2), ey + 2, 'f');
  if (mode === 'squash') {
    px(ctx, Math.round(cx - 1), ey + 2, 'o');
    px(ctx, Math.round(cx), ey + 2, 'o');
  }
  return canvas;
}

/* ---------------------------- Rubber duck ------------------------------- */

function paintDuck(mode = 'float', frame = 0) {
  const canvas = makeCanvas(20, 18);
  const ctx = ctx2d(canvas);
  const bob = mode === 'stun' ? 0 : (frame % 2 ? 1 : 0);
  const y = 6 + bob;
  // body
  ellipse(ctx, 9, y + 5, 7.4, 5.2, 'o');
  ellipse(ctx, 9, y + 5, 6.4, 4.2, 'y');
  ellipse(ctx, 8, y + 6.2, 4.6, 2.4, 'a');
  // tail
  ellipse(ctx, 2.5, y + 2, 2.4, 2.0, 'o');
  ellipse(ctx, 2.8, y + 2, 1.5, 1.2, 'y');
  // head
  ellipse(ctx, 13, y, 4.6, 4.2, 'o');
  ellipse(ctx, 13, y, 3.7, 3.3, 'y');
  // beak
  rect(ctx, 16, y + 1, 3, 2, 'o');
  rect(ctx, 16, y + 1, 2, 1, 'p');
  // eye
  if (mode === 'stun') {
    px(ctx, 13, y - 1, 'o'); px(ctx, 15, y - 1, 'o');
    px(ctx, 14, y, 'o');
  } else {
    rect(ctx, 14, y - 1, 1, 2, 'n');
    px(ctx, 14, y - 1, 'w');
  }
  px(ctx, 11, y + 1, 'f');
  // wind-up key on back
  if (mode === 'wind') {
    rect(ctx, 6, y - 4, 2, 4, 'o');
    rect(ctx, 4, y - 5, 6, 2, 'o');
    rect(ctx, 5, y - 5, 4, 1, 's');
  }
  if (mode === 'charge') {
    // speed lines
    rect(ctx, 0, y + 3, 3, 1, 'w');
    rect(ctx, 1, y + 6, 4, 1, 'f');
  }
  if (mode === 'stun') {
    px(ctx, 4, y - 4, 'y');
    px(ctx, 16, y - 3, 'y');
  }
  return canvas;
}

/* ---------------------------- Block soldier ----------------------------- */

function paintBlock(mode = 'idle', frame = 0) {
  const canvas = makeCanvas(20, 22);
  const ctx = ctx2d(canvas);
  const bob = mode === 'idle' && frame % 2 ? 1 : 0;
  const y = 2 + bob;
  // legs
  rect(ctx, 4, 18, 4, 3, 'o');
  rect(ctx, 5, 18, 2, 2, 'b');
  rect(ctx, 12, 18, 4, 3, 'o');
  rect(ctx, 13, 18, 2, 2, 'b');
  // main body block
  rect(ctx, 2, y, 15, 16, 'o');
  rect(ctx, 3, y + 1, 13, 14, 'b');
  rect(ctx, 3, y + 1, 13, 2, 's');
  rect(ctx, 3, y + 12, 13, 3, 't');
  // side studs
  rect(ctx, 1, y + 2, 2, 3, 'o');
  rect(ctx, 16, y + 2, 2, 3, 'o');
  // face
  rect(ctx, 6, y + 5, 2, 2, 'n');
  rect(ctx, 11, y + 5, 2, 2, 'n');
  px(ctx, 6, y + 5, 'w');
  px(ctx, 11, y + 5, 'w');
  rect(ctx, 8, y + 8, 3, 1, 'o');
  px(ctx, 5, y + 8, 'f');
  px(ctx, 13, y + 8, 'f');
  // shield block held in front (facing right/down toward player)
  if (mode !== 'throw') {
    const raise = mode === 'wind' ? -2 : 0;
    rect(ctx, 15, y + 3 + raise, 4, 10, 'o');
    rect(ctx, 16, y + 4 + raise, 2, 8, 'p');
    rect(ctx, 16, y + 4 + raise, 2, 1, 'y');
  } else {
    rect(ctx, 16, y + 1, 3, 3, 'o');
    rect(ctx, 17, y + 2, 1, 1, 'p');
  }
  return canvas;
}

/* ---------------------------- Wind-up mouse ----------------------------- */

function paintMouse(mode = 'run', frame = 0) {
  const canvas = makeCanvas(18, 14);
  const ctx = ctx2d(canvas);
  const y = 4;
  const flick = frame % 2 ? 0 : 1;
  // tail spring
  line(ctx, 2, y + 5, 0, y + 3 + flick, 'o');
  line(ctx, 2, y + 5, 1, y + 6, 'o');
  // body
  ellipse(ctx, 9, y + 5, 5.8, 4.2, 'o');
  ellipse(ctx, 9, y + 5, 4.8, 3.2, 'b');
  ellipse(ctx, 10, y + 6.2, 3.2, 1.8, 't');
  // ears
  ellipse(ctx, 11, y + 1.5, 2.2, 2.2, 'o');
  ellipse(ctx, 11, y + 1.5, 1.2, 1.2, 'f');
  // eye
  rect(ctx, 12, y + 4, 1, 2, 'n');
  px(ctx, 12, y + 4, 'w');
  px(ctx, 14, y + 6, 'x');
  // wind-up key
  if (mode === 'fuse') {
    rect(ctx, 6, y - 2, 2, 3, 'o');
    rect(ctx, 4, y - 3, 6, 2, 'o');
    rect(ctx, 5, y - 3, 4, 1, 'x');
    px(ctx, 6 + (frame % 2), y - 3, 'y');
    // fuse spark
    px(ctx, 16, y - 1 - (frame % 2), 'y');
    px(ctx, 17, y - 2 - (frame % 2), 'x');
  } else {
    rect(ctx, 6, y + 1, 2, 2, 'o');
    rect(ctx, 4, y, 6, 2, 'o');
    rect(ctx, 5, y, 4, 1, 's');
  }
  // legs
  px(ctx, 7 + flick, y + 9, 'o');
  px(ctx, 11 - flick, y + 9, 'o');
  return canvas;
}

/* ---------------------------- Boss: candy machine ----------------------- */

function paintBoss(mode = 'idle', frame = 0) {
  const canvas = makeCanvas(48, 48);
  const ctx = ctx2d(canvas);
  const bob = mode === 'idle' && frame % 2 ? 1 : 0;
  const y = 4 + bob;
  // shadow feet
  rect(ctx, 8, 39, 10, 6, 'o');
  rect(ctx, 9, 40, 8, 4, 'p');
  rect(ctx, 30, 39, 10, 6, 'o');
  rect(ctx, 31, 40, 8, 4, 'p');
  // main rounded machine body
  ellipse(ctx, 24, y + 19, 17.5, 17.0, 'o');
  ellipse(ctx, 24, y + 19, 16.0, 15.0, 'q');
  ellipse(ctx, 24, y + 22, 13.5, 10.5, 'e');
  ellipse(ctx, 24, y + 16, 13.0, 11.0, 'q');
  // glass globe full of gumballs
  ellipse(ctx, 24, y + 10, 11.2, 8.4, 'o');
  ellipse(ctx, 24, y + 10, 9.8, 7.0, 's');
  const balls = [[18, 8, 'y'], [23, 6, 'i'], [28, 9, 'p'], [21, 12, 'q'], [27, 13, 'b'], [25, 10, 'x']];
  for (const [bx, by, col] of balls) ellipse(ctx, bx, by + bob, 1.9, 1.9, 'o'), ellipse(ctx, bx, by + bob, 1.2, 1.2, col);
  // top gear
  rect(ctx, 20, y - 3, 8, 3, 'o');
  rect(ctx, 21, y - 3, 6, 2, 'a');
  rect(ctx, 17, y - 1, 14, 2, 'o');
  rect(ctx, 18, y - 1, 12, 1, 'y');
  // face plate
  rect(ctx, 11, y + 18, 26, 11, 'o');
  rect(ctx, 12, y + 19, 24, 9, 'c');
  // eyes
  const eyeColor = mode === 'phase3' ? 'x' : 'n';
  rect(ctx, 16, y + 21, 4, 4, eyeColor);
  rect(ctx, 28, y + 21, 4, 4, eyeColor);
  px(ctx, 17, y + 22, 'w');
  px(ctx, 29, y + 22, 'w');
  // mouth slot
  rect(ctx, 19, y + 26, 10, 2, 'o');
  rect(ctx, 20, y + 26, 8, 1, mode === 'charge' ? 'y' : 'e');
  // wind-up key on right side
  rect(ctx, 40, y + 17, 4, 3, 'o');
  rect(ctx, 42, y + 13, 3, 11, 'o');
  rect(ctx, 39, y + 12, 9, 3, 'o');
  rect(ctx, 40, y + 13, 7, 1, 'y');
  // arms / candy cannon muzzle
  if (mode === 'throw' || mode === 'phase3') {
    ellipse(ctx, 10, y + 28, 4.2, 4.2, 'o');
    ellipse(ctx, 10, y + 28, 2.8, 2.8, 'p');
  } else {
    ellipse(ctx, 6, y + 24, 4.2, 3.2, 'o');
    ellipse(ctx, 6, y + 24, 2.8, 2.0, 'p');
    ellipse(ctx, 42, y + 28, 4.2, 3.2, 'o');
    ellipse(ctx, 42, y + 28, 2.8, 2.0, 'p');
  }
  if (mode === 'phase3') {
    // crack + exposed glowing core
    ellipse(ctx, 24, y + 34, 3.4, 3.4, 'o');
    ellipse(ctx, 24, y + 34, 2.0, 2.0, 'y');
  }
  if (mode === 'charge') {
    px(ctx, 14, y + 7, 'y');
    px(ctx, 34, y + 12, 'y');
  }
  return canvas;
}

/* ---------------------------- Extra obstacles --------------------------- */

function paintCan(ctx, x, y, w, h) {
  paintShadow(ctx, x, y, w, h);
  rect(ctx, x, y, w, h, 'o');
  rect(ctx, x + 1, y + 2, w - 2, h - 4, 'b');
  rect(ctx, x + 1, y + 2, w - 2, 2, 's');
  rect(ctx, x + 1, y + h - 4, w - 2, 2, 't');
  rect(ctx, x, y, w, 2, 'o');
  rect(ctx, x + 2, y + 1, w - 4, 1, 'c');
  rect(ctx, x + 3, y + Math.round(h / 2) - 2, w - 6, 4, 'y');
  px(ctx, x + 5, y + Math.round(h / 2) - 1, 'x');
  px(ctx, x + 10, y + Math.round(h / 2), 'x');
}

function paintBook(ctx, x, y, w, h) {
  paintShadow(ctx, x, y, w, h);
  rect(ctx, x, y, w, h, 'o');
  rect(ctx, x + 1, y + 1, w - 2, h - 2, 'u');
  rect(ctx, x + 1, y + 1, w - 6, h - 2, 'c');
  rect(ctx, x + w - 4, y + 1, 2, h - 2, 'v');
  rect(ctx, x + 3, y + 4, w - 9, 1, 'v');
  rect(ctx, x + 3, y + 7, w - 11, 1, 'v');
  rect(ctx, x + 3, y + 10, w - 9, 1, 'v');
  px(ctx, x + 2, y + 1, 'w');
}

function paintCrayon(ctx, x, y, w, h) {
  paintShadow(ctx, x, y, w, h);
  rect(ctx, x, y + 4, w, h - 4, 'o');
  rect(ctx, x + 1, y + 5, w - 2, h - 7, 'x');
  rect(ctx, x + 1, y + 5, w - 2, 2, 'f');
  rect(ctx, x + 1, y + h - 6, w - 2, 2, 'e');
  // pointed tip
  for (let i = 0; i < 4; i += 1) rect(ctx, x + i, y + 4 - i, w - i * 2, 1, 'o');
  rect(ctx, x + 1, y + 4, w - 2, 2, 'x');
  rect(ctx, x + 3, y + 2, Math.max(1, w - 6), 2, 'f');
  // label band
  rect(ctx, x + 1, y + Math.round(h / 2), w - 2, 4, 'c');
}

function paintMarble(ctx, x, y, w, h) {
  paintShadow(ctx, x, y, w, h);
  const cx = x + w / 2;
  const cy = y + h / 2;
  ellipse(ctx, cx, cy, w / 2 + 0.6, h / 2 + 0.6, 'o');
  ellipse(ctx, cx, cy, w / 2 - 0.6, h / 2 - 0.6, 's');
  ellipse(ctx, cx + 2, cy + 2, w / 2 - 4, h / 2 - 4, 'b');
  ellipse(ctx, cx - 3, cy - 3, 2.2, 2.2, 'w');
  rect(ctx, Math.round(cx + 1), Math.round(cy), 5, 1, 'q');
  rect(ctx, Math.round(cx + 3), Math.round(cy + 2), 4, 1, 'y');
}

export function paintObstacle(kind, w, h) {
  const canvas = makeCanvas(w, h);
  const ctx = ctx2d(canvas);
  if (kind === 'blocks') paintBlocks(ctx, 0, 0, w, h);
  else if (kind === 'toybox') paintToyBox(ctx, 0, 0, w, h);
  else if (kind === 'can') paintCan(ctx, 0, 0, w, h);
  else if (kind === 'book') paintBook(ctx, 0, 0, w, h);
  else if (kind === 'crayon') paintCrayon(ctx, 0, 0, w, h);
  else if (kind === 'marble') paintMarble(ctx, 0, 0, w, h);
  else paintGift(ctx, 0, 0, w, h);
  return canvas;
}

/* ---------------------------- Public build ------------------------------ */

export function iconSvg(name, options = {}) {
  const rows = CARD_ICON_MAPS[name] || CARD_ICON_MAPS.candy;
  const size = options.size || 24;
  const rects = [];
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y];
    for (let x = 0; x < row.length; x += 1) {
      const key = row[x];
      if (!key || key === '.') continue;
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${hex(key)}"/>`);
    }
  }
  return `<svg class="mod-toybox-icon" width="${size}" height="${size}" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>`;
}

function buildRotations(base) {
  const frames = [];
  for (let i = 0; i < 16; i += 1) {
    frames.push(rotateSprite(base, (i / 16) * Math.PI * 2));
  }
  return frames;
}

export function flashSprite(source) {
  return flashCanvas(source);
}

export function createSprites() {
  const gunFrames = {
    peashooter: buildRotations(paintGun('peashooter')),
    'toffee-rifle': buildRotations(paintGun('toffee-rifle')),
    'lollipop-sniper': buildRotations(paintGun('lollipop-sniper')),
    'bubble-shotgun': buildRotations(paintGun('bubble-shotgun')),
    'caramel-minigun': buildRotations(paintGun('caramel-minigun')),
    'mint-laser': buildRotations(paintGun('mint-laser')),
    'gum-bubbler': buildRotations(paintGun('gum-bubbler')),
    'duck-homing': buildRotations(paintGun('duck-homing'))
  };

  const player = {
    idle: [paintPlayer('idle', 0), paintPlayer('idle', 1)],
    run: [paintPlayer('run', 0), paintPlayer('run', 1), paintPlayer('run', 2), paintPlayer('run', 3)],
    reload: [paintPlayer('reload', 0), paintPlayer('reload', 1), paintPlayer('reload', 2)],
    hurt: paintPlayer('hurt', 0)
  };
  const playerFlash = flashCanvas(player.idle[0]);

  const springFrames = {
    idle: [paintSpring('idle', 0), paintSpring('idle', 1)],
    crouch: [paintSpring('crouch', 0), paintSpring('crouch', 1)],
    leap: [paintSpring('leap', 0), paintSpring('leap', 1)],
    land: [paintSpring('land', 0), paintSpring('land', 1)]
  };
  const springFlash = flashCanvas(springFrames.idle[0]);

  const balloonFrames = {
    float: [0, 1, 2, 3].map((f) => paintBalloon('float', f)),
    inflate: [paintBalloon('inflate', 0), paintBalloon('inflate', 1)],
    shoot: [paintBalloon('shoot', 0)]
  };
  const balloonFlash = flashCanvas(balloonFrames.float[0]);

  const slimeFrames = {
    idle: [paintSlime('idle', 0), paintSlime('idle', 1)],
    squash: [paintSlime('squash', 0)],
    miniIdle: [paintSlime('idle', 0, true), paintSlime('idle', 1, true)],
    miniSquash: [paintSlime('squash', 0, true)]
  };
  const duckFrames = {
    idle: [paintDuck('float', 0), paintDuck('float', 1)],
    wind: [paintDuck('wind', 0), paintDuck('wind', 1)],
    charge: [paintDuck('charge', 0)],
    stun: [paintDuck('stun', 0)]
  };
  const blockFrames = {
    idle: [paintBlock('idle', 0), paintBlock('idle', 1)],
    wind: [paintBlock('wind', 0)],
    throw: [paintBlock('throw', 0)]
  };
  const mouseFrames = {
    run: [paintMouse('run', 0), paintMouse('run', 1)],
    fuse: [paintMouse('fuse', 0), paintMouse('fuse', 1)]
  };
  const bossFrames = {
    idle: [paintBoss('idle', 0), paintBoss('idle', 1)],
    throw: [paintBoss('throw', 0)],
    charge: [paintBoss('charge', 0)],
    phase3: [paintBoss('phase3', 0)]
  };

  const pickups = {
    strawberry: paintPickup('strawberry'),
    candy: paintPickup('candy'),
    pudding: paintPickup('pudding'),
    shield: paintPickup('shield')
  };

  const critters = {};
  for (const [type, modes] of Object.entries({
    cannon: ['idle', 'wind'],
    bouncer: ['idle', 'wind'],
    laser: ['idle', 'wind', 'fire'],
    mummy: ['idle', 'reviving'],
    shielder: ['idle', 'cast'],
    blinker: ['idle', 'strikeWind', 'strike'],
    slingshot: ['idle', 'wind'],
    battery: ['idle'],
    bubblecrab: ['idle', 'wind'],
    spiky: ['idle', 'curl'],
    gacha: ['idle', 'wind'],
    clown: ['idle']
  })) {
    critters[type] = {};
    for (const mode of modes) {
      critters[type][mode] = [paintCritter(type, 0, mode), paintCritter(type, 1, mode)];
    }
  }

  return {
    player,
    playerFlash,
    gunFrames,
    spring: springFrames,
    springFlash,
    balloon: balloonFrames,
    balloonFlash,
    slime: slimeFrames,
    duck: duckFrames,
    block: blockFrames,
    mouse: mouseFrames,
    boss: bossFrames,
    critters,
    pickups,
    background: paintBackground(207),
    backgroundTall: paintBackground(320)
  };
}

/* ---------------------------- Bitmap text ------------------------------- */

export function measurePixelText(text, scale = 1) {
  const chars = String(text).toUpperCase().split('');
  return Math.max(0, chars.length * 6 - 1) * scale;
}

export function drawPixelText(ctx, text, x, y, options = {}) {
  const chars = String(text).toUpperCase().split('');
  const scale = options.scale || 1;
  const color = options.color || PALETTE.c;
  const outline = options.outline === undefined ? PALETTE.o : options.outline;
  const outlineWidth = options.outlineWidth === undefined ? 1 : options.outlineWidth;
  const glyphRows = 7;
  const drawPass = (fill, offX, offY) => {
    ctx.fillStyle = fill;
    for (let i = 0; i < chars.length; i += 1) {
      const glyph = GLYPHS[chars[i]] || GLYPHS[' '];
      const baseX = i * 6 + offX;
      for (let r = 0; r < glyphRows; r += 1) {
        const row = glyph[r];
        for (let col = 0; col < row.length; col += 1) {
          if (row[col] !== '#') continue;
          ctx.fillRect(
            Math.round(x + (baseX + col) * scale),
            Math.round(y + (r + offY) * scale),
            scale,
            scale
          );
        }
      }
    }
  };
  if (outline) {
    const w = Math.max(1, outlineWidth);
    for (let dy = -w; dy <= w; dy += 1) {
      for (let dx = -w; dx <= w; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        if (Math.abs(dx) === w && Math.abs(dy) === w) continue;
        drawPass(outline, dx, dy);
      }
    }
  }
  drawPass(color, 0, 0);
}

export default { PALETTE, createSprites, iconSvg, drawPixelText, measurePixelText };