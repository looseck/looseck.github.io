/* 鲸吞万物 WHALE_EATER.EXE — 像素美术绘制（纯 Canvas 2D 程序化，无外部素材） */

export const C = Object.freeze({
  abyss: '#050A14',
  panel: '#08111E',
  cyan: '#00F5D4',
  cyanDim: '#0B7C74',
  cyanLight: '#9BFFF0',
  purple: '#A855F7',
  purpleDim: '#5B2A8C',
  red: '#FF3366',
  redDark: '#8C1435',
  yellow: '#FFCC33',
  yellowDark: '#9A7A16',
  ink: '#E6FFFB',
  muted: '#5E8A96',
  void: '#02050A',
  steel: '#8FA6B8',
  steelDark: '#3D4E5E',
  bodyDark: '#0B2B3A',
  space: '#140A2E',
  white: '#FFFFFF'
});

export const STAGES = Object.freeze([
  { key: 'fry', code: 'PIXEL_FATTY', name: '像素大肥鱼', short: '鱼苗', threshold: 0 },
  { key: 'whale', code: 'NEON_WHALE', name: '霓虹幼鲸', short: '幼鲸', threshold: 20 },
  { key: 'leviathan', code: 'MECH_LEVIATHAN', name: '机械利维坦', short: '利维坦', threshold: 60 },
  { key: 'kun', code: 'CYBER_KUN', name: '赛博鲲', short: '赛博鲲', threshold: 120 }
]);

export const FINAL_MASS = 120;
export const MASS_THRESHOLDS = Object.freeze(STAGES.map((s) => s.threshold));

/** 可吞噬物与不可吞残骸定义：mass 为吞噬获得质量 */
export const ITEM_DEFS = Object.freeze({
  bubble: { mass: 1, label: '数据泡泡', code: 'BUBBLE', r: 5 },
  keycap: { mass: 2, label: '旧键帽', code: 'KEYCAP', r: 6 },
  keyboard: { mass: 4, label: '旧键盘', code: 'KEYBOARD', r: 9 },
  badge: { mass: 3, label: '工牌', code: 'ID_BADGE', r: 7 },
  thermos: { mass: 3, label: '保温杯', code: 'THERMOS', r: 7 },
  saltfish: { mass: 2, label: '咸鱼', code: 'SALT_FISH', r: 7 },
  errorwin: { mass: 8, label: '迷你 ERROR 弹窗', code: 'ERROR_WIN', r: 11 },
  sign404: { mass: 4, label: '404 牌', code: 'SIGN_404', r: 8 },
  floppy: { mass: 3, label: '软盘', code: 'FLOPPY', r: 7 },
  folder: { mass: 3, label: '文件夹', code: 'FOLDER', r: 7 },
  gear: { mass: 4, label: '齿轮', code: 'GEAR', r: 7 },
  power: { mass: 4, label: '电源键', code: 'POWER_KEY', r: 6 },
  asteroid: { mass: 6, label: '像素小行星', code: 'ASTEROID', r: 10 },
  hazard: { mass: 0, label: '巨型残骸', code: 'BIG_JUNK', r: 16 }
});

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* 以像素网格绘制：u 为逻辑像素边长，网格坐标相对中心 */
function makeGrid(ctx, cx, cy, u) {
  return (gx, gy, gw, gh, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(cx + gx * u), Math.round(cy + gy * u), Math.round(gw * u), Math.round(gh * u));
  };
}

function drawRows(P, rows, color, grow = 0) {
  for (const [x, y, w] of rows) {
    P(x - grow, y - grow, w + grow * 2, 1 + grow * 2, color);
  }
}

/* ---------------- 主角四阶段 ---------------- */

function drawFry(ctx, x, y, u, t) {
  const P = makeGrid(ctx, x, y, u);
  const wag = Math.round(Math.sin(t * 9) * 1);
  // 小扇尾
  P(-8, -1 + wag, 2, 3, C.cyanDim);
  P(-9, -3 + wag, 2, 2, C.cyan);
  P(-9, 1 + wag, 2, 2, C.cyan);
  P(-7, 0, 2, 2, C.cyan);
  // 圆胖身体
  const body = [
    [-2, -3, 4], [-4, -2, 8], [-5, -1, 10], [-5, 0, 10],
    [-4, 1, 8], [-3, 2, 6], [-1, 3, 4]
  ];
  drawRows(P, body, C.void, 1);
  drawRows(P, body, C.cyan);
  // 腹部亮面
  P(-3, 2, 5, 1, C.cyanLight);
  P(-4, 1, 2, 1, C.cyanLight);
  P(-2, -3, 3, 1, C.cyanLight);
  // 短鳍
  P(-1, -5, 3, 1, C.cyan);
  P(-1, -5, 3, 1, C.cyanLight);
  P(-4, 3, 3, 1, C.cyanDim);
  // 大眼（占脸 1/3）
  P(1, -2, 3, 3, C.void);
  P(1, -2, 3, 3, C.white);
  P(2, -1, 2, 2, C.void);
  P(3, -1, 1, 1, C.white);
  // 嘴
  P(4, 1, 2, 1, C.void);
  // 腮红点
  P(0, 1, 1, 1, C.purple);
}

function drawNeonWhale(ctx, x, y, u, t) {
  const P = makeGrid(ctx, x, y, u);
  const wag = Math.round(Math.sin(t * 6) * 1);
  // 大叉尾
  P(-10, -2 + wag, 2, 3, C.cyan);
  P(-11, -4 + wag, 2, 3, C.cyan);
  P(-11, 1 + wag, 2, 3, C.cyan);
  P(-8, -1 + wag, 2, 4, C.cyanDim);
  // 拉长圆鲸身体
  const body = [
    [-3, -4, 8], [-5, -3, 12], [-6, -2, 14], [-7, -1, 15], [-7, 0, 15],
    [-6, 1, 14], [-5, 2, 12], [-3, 3, 8], [-1, 4, 5]
  ];
  drawRows(P, body, C.cyan, 1);
  drawRows(P, body, C.bodyDark);
  // 霓虹内走线（呼吸亮度）
  const lineA = Math.sin(t * 4) > -0.2 ? C.purple : C.purpleDim;
  const lineB = Math.sin(t * 4 + 1) > -0.4 ? C.cyan : C.cyanDim;
  P(-4, -2, 9, 1, lineA);
  P(-5, 2, 8, 1, lineA);
  P(2, -3, 5, 1, lineB);
  P(-6, 1, 2, 1, lineB);
  // 下颌加厚
  P(0, 3, 7, 1, C.cyanDim);
  // 窄长霓虹眼
  P(3, -2, 3, 2, C.void);
  P(4, -2, 2, 1, C.cyanLight);
  P(5, -1, 1, 1, C.purple);
  // 嘴
  P(6, 1, 2, 1, C.void);
  // 垃圾拖尾（3–5 个像素垃圾粒子）
  const trail = [[-14, 0, C.yellow, 0], [-15, 2, C.purple, 1], [-13, -2, C.cyan, 2], [-17, 1, C.steel, 3], [-16, 3, C.red, 4]];
  for (const [tx, ty, color, phase] of trail) {
    if (Math.sin(t * 3 + phase) < -0.55) continue;
    const dx = Math.round(Math.sin(t * 5 + phase) * 1);
    P(tx + dx, ty, 1, 1, color);
  }
}

function drawMechLeviathan(ctx, x, y, u, t) {
  const P = makeGrid(ctx, x, y, u);
  // 背脊排气管
  P(-6, -9, 2, 5, C.steel);
  P(-6, -9, 2, 1, C.steelDark);
  P(-6, -10, 2, 1, C.yellow);
  P(-2, -8, 1, 4, C.steelDark);
  P(-2, -8, 1, 1, C.red);
  // 烟
  const smoke = Math.floor(t * 6) % 3;
  P(-7 - smoke, -12 + smoke, 1, 1, C.muted);
  // 锯齿金属尾
  P(-11, -1, 2, 4, C.steelDark);
  P(-12, -3, 2, 2, C.steel);
  P(-12, 1, 2, 2, C.steel);
  P(-9, 0, 2, 3, C.steelDark);
  // 宽肩方块装甲主体
  const hull = [
    [-4, -6, 7], [-6, -5, 11], [-7, -4, 13], [-7, -3, 13], [-7, -2, 14],
    [-7, -1, 14], [-6, 0, 13], [-6, 1, 13], [-5, 2, 11], [-4, 3, 9], [-3, 4, 6]
  ];
  drawRows(P, hull, C.void, 1);
  drawRows(P, hull, C.steel);
  // 暗面装甲下沿
  drawRows(P, [[-6, 2, 11], [-5, 3, 9], [-3, 4, 6], [-4, -6, 7]], C.steelDark);
  // 装甲分缝
  P(-6, -1, 13, 1, C.steelDark);
  P(0, -5, 1, 4, C.steelDark);
  P(-2, 0, 1, 3, C.steelDark);
  // 肩甲铆钉
  P(-6, -4, 1, 1, C.yellow);
  P(-6, 0, 1, 1, C.yellow);
  P(-3, -4, 1, 1, C.ink);
  P(3, -4, 1, 1, C.ink);
  // 体侧齿轮
  P(-6, 1, 4, 3, C.void);
  P(-5, 2, 2, 1, C.steel);
  P(-4, 1, 1, 3, C.steel);
  P(-5, 1, 2, 1, C.steel);
  // 腹下推进喷口
  P(-3, 5, 3, 1, C.steelDark);
  P(0, 5, 3, 1, C.steelDark);
  const flame = Math.floor(t * 12) % 2 === 0 ? C.cyan : C.cyanDim;
  P(-2, 6, 1, 1, flame);
  P(1, 6, 1, 1, flame);
  // 嵌入旧 UI 图标：ERROR 框 + 文件夹
  P(-2, -4, 5, 3, C.red);
  P(-1, -3, 3, 1, C.panel);
  P(1, -3, 1, 1, C.white);
  P(1, 1, 4, 3, C.void);
  P(1, 1, 4, 1, C.yellow);
  P(2, 2, 3, 1, C.yellowDark);
  // 机械眼（红圈 + 白芯 + 扫描横线）
  P(3, -3, 4, 4, C.void);
  P(3, -3, 4, 4, C.red);
  P(4, -2, 2, 2, C.white);
  P(4, -2, 2, 1, C.redDark);
  P(5, -1, 1, 1, C.void);
  // 嘴部格栅
  P(5, 2, 3, 1, C.void);
  P(6, 2, 2, 1, C.steelDark);
  // 故障扫描线跳位
  const scanY = -6 + (Math.floor(t * 9) % 10);
  P(-7 + ((Math.floor(t * 9) % 3)), scanY, 12, 1, C.red);
}

function drawCyberKun(ctx, x, y, u, t) {
  const P = makeGrid(ctx, x, y, u);
  const tick = Math.floor(t * 5);
  // 尾后数据流碎屑
  for (let i = 0; i < 5; i += 1) {
    const drift = (tick + i) % 4;
    P(-16 - i * 1.5 - drift * 0.4, -3 + i * 2, 1, 1, i % 2 ? C.cyanDim : C.purpleDim);
  }
  // 星空巨躯（头在右，尾在左）
  const body = [
    [-7, -4, 10], [-9, -3, 13], [-10, -2, 17], [-10, -1, 19], [-10, 0, 19],
    [-9, 1, 17], [-8, 2, 14], [-6, 3, 10], [-3, 4, 6]
  ];
  // 背鳍（向上，电路星云）
  const dorsal = [[-4, -6, 5], [-3, -7, 4], [-2, -8, 2]];
  // 胸鳍（向下后掠，电路星云）
  const pectoral = [[0, 4, 5], [-2, 5, 6], [-5, 6, 6], [-8, 7, 5], [-11, 8, 3]];
  // 分叉尾鳍
  const tail = [
    [-11, -2, 3, 5], [-14, -5, 3, 4], [-15, -1, 3, 3], [-14, 3, 3, 4], [-16, -6, 2, 1], [-16, 6, 2, 1]
  ];
  // 外描边
  drawRows(P, dorsal, C.void, 1);
  drawRows(P, pectoral, C.void, 1);
  for (const [tx, ty, tw, th] of tail) P(tx - 1, ty - 1, tw + 2, th + 2, C.void);
  drawRows(P, body, C.void, 1);
  // 尾鳍 / 星云鳍填色
  for (const [tx, ty, tw, th] of tail) P(tx, ty, tw, th, C.purple);
  P(-14, -5, 3, 1, C.cyan);
  P(-15, 4, 3, 1, C.cyanDim);
  drawRows(P, dorsal, C.purple);
  P(-3, -7, 3, 1, C.cyan);
  P(-2, -8, 2, 1, C.cyanLight);
  drawRows(P, pectoral, C.purple);
  // 鳍面电路星云纹
  P(-2, 5, 3, 1, tick % 2 ? C.cyan : C.cyanDim);
  P(-5, 6, 3, 1, C.cyanDim);
  P(-9, 7, 2, 1, C.yellow);
  P(-10, 8, 2, 1, C.cyanDim);
  // 巨躯填色与星云
  drawRows(P, body, C.space);
  drawRows(P, [[-9, 1, 17], [-8, 2, 14], [-6, 3, 10], [-3, 4, 6]], '#0E0A24');
  // 星点
  const stars = [
    [-7, -3], [-4, -1], [-6, 1], [-2, 0], [0, -2], [-2, -3],
    [2, 1], [-4, 2], [1, 3], [-8, 0], [3, -3], [-1, 2]
  ];
  for (let i = 0; i < stars.length; i += 1) {
    const [sx, sy] = stars[i];
    const tw = (tick + i) % 5 === 0;
    P(sx, sy, 1, 1, tw ? C.white : (i % 3 === 0 ? C.cyan : (i % 3 === 1 ? C.purple : C.ink)));
  }
  // 星座连线
  P(-5, 0, 2, 1, C.purpleDim);
  P(-1, -1, 2, 1, C.cyanDim);
  P(1, 0, 1, 1, C.cyanDim);
  // 头部星云高光与巨眼
  P(4, -3, 3, 3, C.void);
  P(4, -3, 3, 3, C.cyanLight);
  P(5, -2, 2, 2, C.purple);
  P(5, -2, 1, 1, C.white);
  // 口腔与下颌
  P(6, 1, 4, 1, C.void);
  P(7, 2, 2, 1, C.void);
  P(5, 3, 4, 1, C.cyanDim);
  // 背脊边缘像素崩坏缺口
  const notches = [
    [-9, -3, 0], [-5, -4, 1], [-10, -1, 2], [3, -4, 0], [8, 1, 1],
    [-3, 3, 2], [-8, 2, 1], [-10, 7, 0], [-7, 7, 2], [-11, 8, 1], [-4, 4, 0]
  ];
  for (const [nx, ny, phase] of notches) {
    if ((tick + phase) % 3 === 0) {
      P(nx, ny, 1, 1, C.abyss);
      P(nx + 1, ny, 1, 1, (tick + phase) % 2 ? C.red : C.cyan);
    }
  }
}

/* 主角像素缓冲：64×64 逻辑格子，1 格 = 1 像素，最后按网格单位 u 最近邻放大并旋转，避免直角边发糊 */
const HERO_BUF_SIZE = 64;
const HERO_BUF_CENTER = 32;
let heroBuf = null;
let heroBufCtx = null;

function ensureHeroBuffer() {
  if (heroBufCtx || typeof document === 'undefined') return heroBufCtx;
  heroBuf = document.createElement('canvas');
  heroBuf.width = HERO_BUF_SIZE;
  heroBuf.height = HERO_BUF_SIZE;
  heroBufCtx = heroBuf.getContext('2d');
  if (!heroBufCtx) return null;
  heroBufCtx.imageSmoothingEnabled = false;
  return heroBufCtx;
}

function drawStageInto(ctx, stageIndex, x, y, u, t) {
  if (stageIndex === 0) drawFry(ctx, x, y, u, t);
  else if (stageIndex === 1) drawNeonWhale(ctx, x, y, u, t);
  else if (stageIndex === 2) drawMechLeviathan(ctx, x, y, u, t);
  else drawCyberKun(ctx, x, y, u, t);
}

/**
 * 绘制主角。
 * opts.facing: 1 朝右 / -1 朝左（水平镜像）
 * opts.pitch:  俯仰角（弧度，>0 低头，<0 抬头；按朝向换算到世界旋转）
 * opts.squash: 转向瞬间横向压扁系数（0.82~1），纵向相应轻微拉伸
 */
export function drawHero(ctx, stageIndex, x, y, r, t, opts) {
  const u = Math.max(2, Math.round(r / 5));
  const o = opts || {};
  const facing = o.facing === -1 ? -1 : 1;
  const pitch = Number.isFinite(o.pitch) ? o.pitch : 0;
  const rawSquash = Number.isFinite(o.squash) ? o.squash : 1;
  const squash = Math.min(1.08, Math.max(0.72, rawSquash));
  const stretch = 1 + (1 - squash) * 0.45;
  const bufCtx = ensureHeroBuffer();
  if (!bufCtx) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(pitch * facing);
    ctx.scale(facing * squash, stretch);
    drawStageInto(ctx, stageIndex, 0, 0, u, t);
    ctx.restore();
    return;
  }
  bufCtx.clearRect(0, 0, HERO_BUF_SIZE, HERO_BUF_SIZE);
  bufCtx.save();
  bufCtx.translate(HERO_BUF_CENTER, HERO_BUF_CENTER);
  drawStageInto(bufCtx, stageIndex, 0, 0, 1, t);
  bufCtx.restore();
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(pitch * facing);
  ctx.scale(facing * u * squash, u * stretch);
  ctx.drawImage(heroBuf, -HERO_BUF_CENTER, -HERO_BUF_CENTER);
  ctx.restore();
}

/* ---------------- 可吞噬物图标 ---------------- */

export function drawItem(ctx, item, t) {
  const { type, x, y, r } = item;
  const u = Math.max(3, Math.round(r / 2.8)) + (type === 'bubble' ? 1 : 0);
  const P = makeGrid(ctx, x, y, u);
  const wob = Math.sin(t * 3 + (item.seed || 0)) > 0.82 ? 1 : 0;

  switch (type) {
    case 'bubble': {
      // 空心像素环 + 高光
      P(-1, -1, 2, 2, C.abyss);
      P(-1, -1, 1, 1, C.cyanDim);
      P(0, -1, 1, 1, C.cyan);
      P(1, -1, 1, 1, C.void);
      P(-1, 0, 1, 1, C.cyan);
      P(1, 0, 1, 1, C.cyan);
      P(-1, 1, 1, 1, C.void);
      P(0, 1, 1, 1, C.cyan);
      P(1, 1, 1, 1, C.cyanDim);
      P(-1, -1, 1, 1, C.cyanLight);
      break;
    }
    case 'keycap': {
      P(-1, -1 + wob, 3, 3, C.void);
      P(-1, -1 + wob, 3, 1, C.steel);
      P(-1, -1 + wob, 3, 3, C.steel);
      P(-1, 0 + wob, 3, 2, C.steelDark);
      P(0, 0 + wob, 1, 1, C.yellow);
      break;
    }
    case 'keyboard': {
      P(-3, -1 + wob, 7, 3, C.void);
      P(-3, -1 + wob, 7, 3, C.steelDark);
      for (let i = 0; i < 5; i += 1) {
        P(-2 + i, -1 + wob, 1, 1, C.steel);
        P(-2 + i, 1 + wob, 1, 1, i === 2 ? C.yellow : C.steel);
      }
      P(-2, 0 + wob, 4, 1, C.void);
      break;
    }
    case 'badge': {
      P(-1, -3, 1, 2, C.cyan);
      P(-2, -1, 4, 5, C.void);
      P(-2, -1, 4, 5, C.ink);
      P(-1, 0, 2, 2, C.steelDark);
      P(-1, 3, 2, 1, C.muted);
      break;
    }
    case 'thermos': {
      P(-1, -3, 2, 1, C.void);
      P(-2, -2, 4, 6, C.void);
      P(-2, -2, 4, 6, C.steel);
      P(-2, -2, 4, 1, C.steelDark);
      P(-2, 0, 4, 1, C.red);
      P(-2, 2, 4, 1, C.steelDark);
      P(0, -4 - wob, 1, 1, C.ink);
      break;
    }
    case 'saltfish': {
      P(-1, -1, 3, 2, C.void);
      P(-1, -1, 3, 2, C.ink);
      P(-3, -2, 2, 1, C.void);
      P(-3, 1, 2, 1, C.void);
      P(-3, -1, 2, 2, C.ink);
      P(-2, 0, 1, 1, C.muted);
      P(1, -1, 1, 1, C.void);
      P(2, 0, 1, 1, C.void);
      break;
    }
    case 'errorwin': {
      P(-3, -2, 7, 5, C.void);
      P(-3, -2, 7, 5, C.red);
      P(-2, -1, 5, 3, C.panel);
      P(-2, -2, 5, 1, C.red);
      P(1, -2, 1, 1, C.white);
      P(-1, 0, 3, 1, C.red);
      P(-1, 1, 2, 1, C.yellow);
      break;
    }
    case 'sign404': {
      P(-2, -2, 5, 4, C.void);
      P(-2, -2, 5, 4, C.yellow);
      P(-2, -1, 5, 1, C.red);
      P(-1, 0, 1, 1, C.void);
      P(1, 0, 1, 1, C.void);
      P(0, 1, 1, 1, C.red);
      break;
    }
    case 'floppy': {
      P(-2, -2, 5, 5, C.void);
      P(-2, -2, 5, 5, C.purple);
      P(-1, -2, 3, 2, C.steel);
      P(-1, 1, 3, 2, C.ink);
      P(-1, -2, 1, 1, C.void);
      break;
    }
    case 'folder': {
      P(-3, -2, 3, 1, C.yellow);
      P(-3, -1, 7, 4, C.yellow);
      P(-3, -1, 7, 1, C.yellowDark);
      P(-2, 1, 4, 1, C.yellowDark);
      break;
    }
    case 'gear': {
      P(-1, -3, 2, 1, C.cyan);
      P(-1, 2, 2, 1, C.cyan);
      P(-3, -1, 1, 2, C.cyan);
      P(2, -1, 1, 2, C.cyan);
      P(-2, -2, 4, 4, C.void);
      P(-2, -2, 4, 4, C.steel);
      P(-1, -1, 2, 2, C.void);
      P(-1, -1, 2, 2, C.cyanDim);
      break;
    }
    case 'power': {
      P(-2, -1, 5, 2, C.void);
      P(-2, 0, 1, 1, C.red);
      P(2, 0, 1, 1, C.red);
      P(-1, -1, 1, 1, C.red);
      P(1, -1, 1, 1, C.red);
      P(-1, 1, 1, 1, C.red);
      P(1, 1, 1, 1, C.red);
      P(-1, -1, 1, 1, C.red);
      P(0, -2, 1, 2, C.red);
      P(1, -1, 1, 1, C.red);
    }
      break;
    case 'asteroid': {
      P(-2, -2, 4, 4, C.void);
      P(-2, -2, 4, 4, C.steelDark);
      P(-1, -2, 2, 1, C.steel);
      P(-2, 0, 1, 1, C.steel);
      P(-2, 1, 1, 1, C.yellow);
      P(2, 0, 2, 1, C.yellow);
      P(3, 0, 1, 1, C.void);
      const trail = Math.floor(t * 8) % 2;
      P(-3 - trail, 0, 1, 1, C.purple);
      P(-4, 0, 1, 1, C.cyanDim);
      break;
    }
    case 'hazard': {
      const pulse = Math.floor(t * 4) % 2 ? C.red : C.redDark;
      P(-3, -2, 7, 5, pulse);
      P(-2, -1, 5, 3, C.void);
      P(-2, -1, 5, 3, C.steelDark);
      P(-1, 0, 1, 1, C.steel);
      P(1, 1, 1, 1, C.red);
      P(-4, -3, 2, 2, C.redDark);
      P(3, 2, 2, 2, C.redDark);
      break;
    }
    default:
      P(-1, -1, 3, 3, C.cyan);
  }
}

/* HUD 像素图标（内联 SVG，16×16 网格） */
export const ICONS = Object.freeze({
  pause: '<svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="2" width="3" height="12" fill="currentColor"/><rect x="10" y="2" width="3" height="12" fill="currentColor"/></svg>',
  soundOn: '<svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="6" width="3" height="4" fill="currentColor"/><rect x="5" y="4" width="2" height="8" fill="currentColor"/><rect x="7" y="3" width="1" height="10" fill="currentColor"/><rect x="10" y="5" width="1" height="6" fill="currentColor"/><rect x="12" y="3" width="1" height="2" fill="currentColor"/><rect x="12" y="11" width="1" height="2" fill="currentColor"/><rect x="13" y="7" width="1" height="2" fill="currentColor"/></svg>',
  soundOff: '<svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="6" width="3" height="4" fill="currentColor"/><rect x="5" y="4" width="2" height="8" fill="currentColor"/><rect x="7" y="3" width="1" height="10" fill="currentColor"/><rect x="10" y="5" width="1" height="1" fill="currentColor"/><rect x="11" y="6" width="1" height="1" fill="currentColor"/><rect x="12" y="7" width="1" height="2" fill="currentColor"/><rect x="11" y="9" width="1" height="1" fill="currentColor"/><rect x="10" y="10" width="1" height="1" fill="currentColor"/><rect x="13" y="5" width="1" height="1" fill="currentColor"/><rect x="13" y="10" width="1" height="1" fill="currentColor"/></svg>',
  vibrateOn: '<svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true"><rect x="6" y="3" width="4" height="10" fill="currentColor"/><rect x="3" y="5" width="1" height="6" fill="currentColor"/><rect x="1" y="7" width="1" height="2" fill="currentColor"/><rect x="12" y="5" width="1" height="6" fill="currentColor"/><rect x="14" y="7" width="1" height="2" fill="currentColor"/></svg>',
  vibrateOff: '<svg viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true"><rect x="6" y="3" width="4" height="10" fill="currentColor"/><rect x="2" y="7" width="1" height="1" fill="currentColor"/><rect x="3" y="8" width="1" height="1" fill="currentColor"/><rect x="2" y="9" width="1" height="1" fill="currentColor"/><rect x="13" y="7" width="1" height="1" fill="currentColor"/><rect x="12" y="8" width="1" height="1" fill="currentColor"/><rect x="13" y="9" width="1" height="1" fill="currentColor"/></svg>'
});
