/* ==========================================================================
   Module: cyber-fishing-render (霓虹钓手 · Canvas 2D 像素渲染)
   --------------------------------------------------------------------------
   逻辑画布 384×216、关闭平滑、硬边缘像素；左侧码头 + 提亮放大的像素钓鱼人、
   四档鱼竿外形 / 鱼线配色、夜间港湾与水下鱼影、24 条鱼与电子垃圾的程序化
   像素绘制、粒子系统（水滴 / 涟漪 / 气泡 / 火花 / 金粉）、屏幕震动（只偏移
   画布）与白闪 / 边缘红晕。收线阶段不再画张力条（判定轨道是 DOM 层）。
   ========================================================================== */

export const VIEW_W = 384;
export const VIEW_H = 216;
const WATER_Y = 108;
const DOCK_Y = 150;
const MAX_PARTICLES = 240;

const PALETTE = {
  skyTop: '#050b18',
  skyMid: '#081524',
  skyLow: '#0d2136',
  city: '#0b1930',
  cityFar: '#0a1424',
  windowA: '#3ee6c4',
  windowB: '#ff7bd5',
  windowC: '#ffd479',
  waterTop: '#0f2b4a',
  waterMid: '#0a1c33',
  waterDeep: '#050e1c',
  foam: '#a8f7ff',
  line: '#cfe6ff',
  lineDanger: '#ff5c7a',
  hook: '#cfd8e3',
  white: '#eef6ff',
  gold: '#ffd479',
  pink: '#ff7bd5',
  cyan: '#5be7ff',
  mint: '#3ee6c4',
  purple: '#b08cff',
  red: '#ff5c7a',
  gray: '#8fa3b8'
};

const JUNK_IDS = new Set([
  'dead-mouse', 'expired-token', 'bsod-keycap', 'swollen-battery', 'moldy-cookie', 'mystery-usb',
  'single-earbud', 'weedy-hdd', 'intern-badge', 'lost-404', 'todo-note', 'rubber-duck'
]);

const RARITY_COLORS = {
  common: '#cfe6ff',
  rare: '#5be7ff',
  epic: '#b08cff',
  legend: '#ffd479',
  exotic: '#ff7bd5',
  junk: '#8fa3b8'
};

const ICON_ACCENTS = ['#ff9f45', '#ff7bd5', '#5be7ff', '#ffd479', '#3ee6c4', '#b08cff'];

/* 没有专属 FISH_ART 的鱼：用 id 哈希生成独立像素鱼矩阵（13×9 格，与专属
   鱼稿共用同一 3px 像素密度与绘制通道），保证每条鱼图标各不相同且清晰。 */
function buildFishIconArt(entry, rarity) {
  const seed = hashString(entry?.id || 'fish');
  const main = RARITY_COLORS[rarity] || PALETTE.cyan;
  const accent = ICON_ACCENTS[seed % ICON_ACCENTS.length];
  const palette = [main, accent, '#061423', '#eaf3ff'];
  const cols = 13;
  const rows = 9;
  const grid = Array.from({ length: rows }, () => Array(cols).fill('.'));
  const set = (x, y, value) => {
    if (x >= 0 && x < cols && y >= 0 && y < rows) grid[y][x] = value;
  };
  const bw = 6 + (seed % 4);
  const bh = 4 + ((seed >> 3) % 3);
  const x0 = 4;
  const cy = 4;
  const half = Math.floor(bh / 2);
  const bodyMid = x0 + Math.floor((bw - 1) / 2);
  for (let r = -half; r <= half; r += 1) {
    const t = r / (half + 0.45);
    const w = Math.max(1, Math.round((bw / 2) * Math.sqrt(Math.max(0.1, 1 - t * t))));
    for (let x = bodyMid - w; x <= bodyMid + w; x += 1) set(x, cy + r, '1');
  }
  // 尾鳍（三种剪影）
  const tailType = (seed >> 6) % 3;
  const tx = x0 - 1;
  if (tailType === 0) {
    for (let k = 0; k <= 2; k += 1) {
      const spread = k === 0 ? 0 : k === 1 ? 1 : 2;
      for (let dy = -spread; dy <= spread; dy += 1) set(tx - k, cy + dy, '2');
    }
  } else if (tailType === 1) {
    for (let dy = -2; dy <= 2; dy += 1) set(tx, cy + dy, '2');
    set(tx - 1, cy - 2, '2');
    set(tx - 1, cy, '2');
    set(tx - 1, cy + 2, '2');
  } else {
    set(tx, cy, '2');
    set(tx - 1, cy - 1, '2');
    set(tx - 1, cy + 1, '2');
    set(tx - 2, cy - 2, '2');
    set(tx - 2, cy + 2, '2');
  }
  // 背鳍
  set(bodyMid - 1, cy - half - 1, '2');
  set(bodyMid, cy - half - 1, '2');
  set(bodyMid + 1, cy - half - 1, '2');
  // 腹部高光
  for (let x = bodyMid - 2; x <= bodyMid + 2; x += 1) {
    if (grid[cy + half][x] === '1') set(x, cy + half, '4');
  }
  // 花纹（五种）
  const pattern = (seed >> 9) % 5;
  if (pattern === 1) {
    for (let x = x0 + 1; x < x0 + bw - 1; x += 2) {
      for (let y = cy - half; y <= cy + half; y += 1) if (grid[y][x] === '1') set(x, y, '2');
    }
  } else if (pattern === 2) {
    for (let y = cy - half; y <= cy + half; y += 1) {
      for (let x = x0; x < x0 + bw; x += 1) {
        if (grid[y][x] === '1' && (x + y + seed) % 4 === 0) set(x, y, '2');
      }
    }
  } else if (pattern === 3) {
    for (let x = x0; x < x0 + bw; x += 1) if (grid[cy][x] === '1') set(x, cy, '2');
  } else if (pattern === 4) {
    for (let x = x0 + 1; x < x0 + bw - 1; x += 3) {
      if (grid[cy - 1][x] === '1') set(x, cy - 1, '2');
      if (grid[cy + 1][x + 1] === '1') set(x + 1, cy + 1, '2');
    }
  }
  // 眼睛 + 嘴
  set(x0 + bw - 2, cy - (half > 1 ? 1 : 0), '3');
  set(x0 + bw - 1, cy + 1, '2');
  return { palette, rows: grid.map((row) => row.join('')) };
}

function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function rand01(seed) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

/* 城市剪影：固定种子，帧间稳定 --------------------------------------------- */
function buildSkyline(seed, count, baseY, maxHeight) {
  const buildings = [];
  for (let i = 0; i < count; i += 1) {
    const r = rand01(seed + i * 7.31);
    const width = 10 + Math.floor(r * 18);
    const height = 12 + Math.floor(rand01(seed + i * 3.17) * maxHeight);
    buildings.push({ x: i * 26 + Math.floor(r * 6), w: width, h: height, y: baseY - height, lit: rand01(seed + i * 5.7) > 0.45 });
  }
  return buildings;
}

export function createRenderer(canvas, { reduced = false } = {}) {
  let ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  ctx.imageSmoothingEnabled = false;

  let reducedMotion = Boolean(reduced);
  let shakeEnabled = true;
  let shakeAmp = 0;
  let shakeDur = 0;
  let shakeTime = 0;
  let shakeX = 0;
  let shakeY = 0;
  let flashColor = null;
  let flashAlpha = 0;
  let flashDur = 0;
  let flashTime = 0;
  let vignette = 0;
  let vignetteTime = 0;
  let lowFps = false;

  /* 结算弹窗右侧的像素渔获图：复用主舞台同一套鱼 / 电子垃圾像素画法，
     画到独立的 128×96 逻辑画布上（统一像素密度、关闭平滑、无 emoji / 外链图）。 */
  function drawCreaturePortrait(targetCanvas, entry, rarity = 'common', { reduced: isReduced = false } = {}) {
    if (!targetCanvas || !entry) return false;
    const portrait = targetCanvas.getContext('2d');
    if (!portrait) return false;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    const isJunk = Boolean(JUNK_IDS.has(entry.id)) || rarity === 'junk';
    const glowColor = RARITY_COLORS[rarity] || PALETTE.cyan;
    portrait.setTransform(1, 0, 0, 1, 0, 0);
    portrait.clearRect(0, 0, w, h);
    portrait.imageSmoothingEnabled = false;
    // 水缸底色
    portrait.fillStyle = '#061423';
    portrait.fillRect(0, 0, w, h);
    portrait.fillStyle = 'rgba(91, 231, 255, 0.07)';
    for (let gy = 6; gy < h; gy += 8) portrait.fillRect(0, gy, w, 1);
    for (let gx = 6; gx < w; gx += 8) portrait.fillRect(gx, 0, 1, h);
    // 稀有度光晕
    const cx = Math.round(w / 2);
    const cy = Math.round(h / 2);
    const halo = portrait.createRadialGradient(cx, cy, 2, cx, cy, Math.min(w, h) * 0.5);
    halo.addColorStop(0, glowColor);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    portrait.globalAlpha = isJunk ? 0.16 : 0.3;
    portrait.fillStyle = halo;
    portrait.beginPath();
    portrait.arc(cx, cy, Math.min(w, h) * 0.5, 0, Math.PI * 2);
    portrait.fill();
    portrait.globalAlpha = 1;
    // 水底沙台
    portrait.fillStyle = 'rgba(143, 163, 184, 0.22)';
    portrait.fillRect(10, h - 12, w - 20, 2);
    portrait.fillStyle = 'rgba(143, 163, 184, 0.12)';
    portrait.fillRect(18, h - 9, w - 36, 2);

    const swap = ctx;
    ctx = portrait;
    try {
      if (isJunk) {
        ctx.save();
        ctx.translate(cx, cy + 2);
        ctx.scale(6, 6);
        drawJunkShape(entry, 0, 0);
        ctx.restore();
      } else {
        const s0 = Math.min(2.7, Math.max(0.9, (entry?.len?.[1] || 24) / 40));
        const boost = Math.max(1.5, Math.min(3.2, 2.3 / s0));
        drawFishShape(entry, rarity, cx, cy, 1, 0, boost);
      }
    } finally {
      ctx = swap;
    }
    // 右下角小气泡（静态像素点，动画交给 CSS，减弱动效时不动）
    portrait.globalAlpha = 0.55;
    portrait.fillStyle = glowColor;
    portrait.fillRect(w - 16, 12, 3, 3);
    portrait.fillRect(w - 22, 20, 2, 2);
    portrait.fillRect(14, 16, 2, 2);
    portrait.globalAlpha = 1;
    void isReduced;
    return true;
  }

  /* 图鉴卡片 48×48 像素图标：与舞台 / 结算弹窗共用同一套鱼与电子垃圾像素画
     （专属 FISH_ART / 参数化像素鱼 / JUNK_ART），统一 3px 像素密度、关闭平滑。
     silhouette=true 时把同一形状转成剪影，用于未解锁 ??? 卡片。 */
  function drawCreatureIcon(targetCanvas, entry, rarity = 'common', { silhouette = false } = {}) {
    if (!targetCanvas || !entry) return false;
    const icon = targetCanvas.getContext('2d');
    if (!icon) return false;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    icon.setTransform(1, 0, 0, 1, 0, 0);
    icon.clearRect(0, 0, w, h);
    icon.imageSmoothingEnabled = false;
    const offDoc = targetCanvas.ownerDocument || document;
    const off = offDoc.createElement('canvas');
    off.width = w;
    off.height = h;
    const offCtx = off.getContext('2d');
    if (!offCtx) return false;
    offCtx.imageSmoothingEnabled = false;
    const cx = Math.round(w / 2);
    const cy = Math.round(h / 2);
    const isJunk = Boolean(JUNK_IDS.has(entry.id)) || rarity === 'junk';
    const swap = ctx;
    ctx = offCtx;
    try {
      if (isJunk) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(3, 3);
        drawJunkShape(entry, 0, 0);
        ctx.restore();
      } else if (FISH_ART[entry.id]) {
        drawFishShape(entry, rarity, cx, cy, 1, 0, 1);
      } else {
        drawPixelGrid(buildFishIconArt(entry, rarity), cx, cy, 1, 3);
      }
    } finally {
      ctx = swap;
    }
    if (silhouette) {
      icon.drawImage(off, 0, 0);
      icon.globalCompositeOperation = 'source-in';
      icon.fillStyle = '#22415d';
      icon.fillRect(0, 0, w, h);
      icon.globalCompositeOperation = 'source-over';
    } else {
      icon.drawImage(off, 0, 0);
    }
    return true;
  }

  let particles = [];
  let time = 0;

  const skylineFar = buildSkyline(11.7, 18, WATER_Y - 4, 42);
  const skylineNear = buildSkyline(29.3, 13, WATER_Y + 2, 26);

  const particleLimit = () => (lowFps ? 120 : MAX_PARTICLES);

  function addParticle(p) {
    if (particles.length >= particleLimit()) return;
    if (reducedMotion && particles.length >= Math.floor(particleLimit() * 0.35)) return;
    particles.push(p);
  }

  function emit(kind, options = {}) {
    const { x = VIEW_W / 2, y = WATER_Y, count = 10, color = PALETTE.foam, spread = 1 } = options;
    const total = reducedMotion ? Math.min(count, Math.ceil(count * 0.35)) : count;
    for (let i = 0; i < total; i += 1) {
      const angle = Math.random() * Math.PI;
      const speed = (0.4 + Math.random() * 1.3) * spread;
      if (kind === 'drop') {
        addParticle({
          type: 'drop',
          x: x + (Math.random() - 0.5) * 14,
          y: y - 1,
          vx: Math.cos(angle) * speed * 0.9,
          vy: -Math.abs(Math.sin(angle)) * speed * 1.6,
          g: 0.11,
          life: 0,
          maxLife: 26 + Math.random() * 14,
          size: Math.random() > 0.6 ? 2 : 1,
          color
        });
      } else if (kind === 'spark') {
        addParticle({
          type: 'spark',
          x,
          y,
          vx: (Math.random() - 0.5) * 3.4 * spread,
          vy: -Math.random() * 2.4 * spread,
          g: 0.05,
          life: 0,
          maxLife: 34 + Math.random() * 20,
          size: Math.random() > 0.5 ? 2 : 1,
          color: Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color
        });
      } else if (kind === 'gold') {
        addParticle({
          type: 'gold',
          x: x + (Math.random() - 0.5) * 220,
          y: -4,
          vx: (Math.random() - 0.5) * 0.4,
          vy: 0.5 + Math.random() * 0.6,
          g: 0,
          life: 0,
          maxLife: 90 + Math.random() * 40,
          size: Math.random() > 0.7 ? 2 : 1,
          color: Math.random() > 0.4 ? PALETTE.gold : PALETTE.pink
        });
      } else if (kind === 'bubble') {
        addParticle({
          type: 'bubble',
          x: x + (Math.random() - 0.5) * 40,
          y: WATER_Y + 20 + Math.random() * 80,
          vx: 0,
          vy: -0.16 - Math.random() * 0.18,
          g: 0,
          life: 0,
          maxLife: 90,
          size: Math.random() > 0.6 ? 2 : 1,
          color: PALETTE.cyan
        });
      }
    }
    if (kind === 'ripple') {
      const rings = reducedMotion ? 1 : Math.min(3, options.count || 1);
      for (let i = 0; i < rings; i += 1) {
        addParticle({
          type: 'ripple',
          x,
          y: y + 1,
          vx: 0,
          vy: 0,
          g: 0,
          life: -i * 6,
          maxLife: 36,
          size: 1,
          color: PALETTE.foam
        });
      }
    }
    if (kind === 'float') {
      addParticle({
        type: 'text',
        x,
        y: y - 6,
        vx: 0,
        vy: -0.42,
        g: 0,
        life: 0,
        maxLife: 48,
        size: 1,
        color: options.color || PALETTE.gold,
        text: options.text || ''
      });
    }
  }

  function updateParticles(dt) {
    const frame = dt * 60;
    particles = particles.filter((p) => {
      p.life += frame;
      if (p.life < 0) return true;
      if (p.type === 'ripple') {
        p.size += 0.09 * frame;
        return p.life < p.maxLife;
      }
      p.x += p.vx * frame;
      p.y += p.vy * frame;
      p.vy += p.g * frame;
      if (p.type === 'drop' && p.y > WATER_Y + 3) return false;
      if (p.type === 'gold' && p.y > VIEW_H + 4) return false;
      if (p.type === 'bubble' && p.y < WATER_Y - 2) return false;
      return p.life < p.maxLife;
    });
  }

  function drawParticles() {
    for (const p of particles) {
      if (p.life < 0) continue;
      const t = p.life / p.maxLife;
      if (p.type === 'ripple') {
        const alpha = Math.max(0, 0.55 - t * 0.55);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(Math.round(p.x), Math.round(p.y), Math.round(p.size * 3), Math.max(1, Math.round(p.size)), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (p.type === 'text') {
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = p.color;
        ctx.font = '8px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p.text, Math.round(p.x), Math.round(p.y));
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      } else {
        ctx.globalAlpha = p.type === 'bubble' ? 0.5 : Math.max(0, 1 - t * 0.85);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawSkyline(list, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (const b of list) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
      if (b.lit) {
        const rows = Math.max(1, Math.floor(b.h / 8));
        for (let r = 0; r < rows; r += 1) {
          const useA = rand01(b.x + r * 2.1) > 0.5;
          ctx.fillStyle = useA ? PALETTE.windowA : PALETTE.windowB;
          ctx.globalAlpha = alpha * 0.5;
          ctx.fillRect(b.x + 3, b.y + 4 + r * 8, 2, 2);
          if (b.w > 16) ctx.fillRect(b.x + b.w - 5, b.y + 6 + r * 8, 2, 2);
        }
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha;
      }
    }
    ctx.globalAlpha = 1;
  }


  /* 每根鱼竿的手持外形与鱼线配色（与 core RODS 的 id 对应） ------------------ */
  const ROD_STYLES = {
    pixel: { line: '#dbe7f5', glow: null, grip: '#6b4a2a', body: '#c98d4a', edge: '#f0c27a' },
    neon: { line: '#7dffe8', glow: 'rgba(91, 231, 255, 0.28)', grip: '#16324a', body: '#5be7ff', edge: '#ff7bd5' },
    quantum: { line: '#c0b0ff', glow: 'rgba(176, 140, 255, 0.26)', grip: '#241a4a', body: '#b08cff', edge: '#6aa8ff' },
    abyss: { line: '#ffd479', glow: 'rgba(255, 212, 121, 0.24)', grip: '#1a1408', body: '#6b5320', edge: '#ffd479' }
  };

  function rodStyle(rod) {
    return ROD_STYLES[rod?.id] || ROD_STYLES.pixel;
  }

  function drawWater(accent, tideId) {
    ctx.fillStyle = PALETTE.waterTop;
    ctx.fillRect(0, WATER_Y, VIEW_W, 34);
    ctx.fillStyle = PALETTE.waterMid;
    ctx.fillRect(0, WATER_Y + 34, VIEW_W, 40);
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(0, WATER_Y + 74, VIEW_W, VIEW_H - WATER_Y - 74);

    // 水面波光
    const rows = reducedMotion ? 1 : 2;
    for (let r = 0; r < rows; r += 1) {
      ctx.globalAlpha = 0.28 - r * 0.09;
      ctx.fillStyle = PALETTE.cyan;
      for (let x = 0; x < VIEW_W; x += 12) {
        const wave = Math.sin((x + time * 40) * 0.08 + r) * 1.4;
        ctx.fillRect(x, Math.round(WATER_Y + 2 + r * 5 + wave), 8, 1);
      }
      ctx.globalAlpha = 1;
    }
    // 水面亮边
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = accent;
    ctx.fillRect(0, WATER_Y - 1, VIEW_W, 1);
    ctx.globalAlpha = 1;

    // 水下剪影水草
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#0b2136';
    for (let i = 0; i < 5; i += 1) {
      const x = 150 + i * 52 + Math.sin(time * 0.6 + i) * 3;
      const h = 20 + (i % 3) * 8;
      ctx.fillRect(Math.round(x), VIEW_H - h - 2, 5, h);
      ctx.fillRect(Math.round(x - 3), VIEW_H - h - 14, 11, 3);
    }
    ctx.globalAlpha = 1;

    if (tideId === 'rising') {
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = PALETTE.mint;
      ctx.fillRect(0, WATER_Y, VIEW_W, 8);
      ctx.globalAlpha = 1;
    } else if (tideId === 'falling') {
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = PALETTE.purple;
      ctx.fillRect(0, WATER_Y, VIEW_W, 8);
      ctx.globalAlpha = 1;
    }
  }

  function drawSky() {
    ctx.fillStyle = PALETTE.skyTop;
    ctx.fillRect(-8, -8, VIEW_W + 16, WATER_Y + 8);
    ctx.fillStyle = PALETTE.skyMid;
    ctx.fillRect(-8, 34, VIEW_W + 16, 40);
    ctx.fillStyle = PALETTE.skyLow;
    ctx.fillRect(-8, 68, VIEW_W + 16, WATER_Y - 60);
    // 星星
    for (let i = 0; i < 26; i += 1) {
      const x = Math.round(rand01(i * 3.7) * VIEW_W);
      const y = Math.round(rand01(i * 7.1) * 66);
      ctx.globalAlpha = 0.25 + rand01(i * 1.3) * 0.5;
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(x, y, 1, 1);
      ctx.globalAlpha = 1;
    }
    // 像素月亮 + 光晕
    const glow = ctx.createRadialGradient(318, 34, 2, 318, 34, 30);
    glow.addColorStop(0, 'rgba(168, 247, 255, 0.34)');
    glow.addColorStop(1, 'rgba(168, 247, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(284, 0, 70, 66);
    ctx.fillStyle = '#dff6ff';
    ctx.fillRect(310, 26, 16, 16);
    ctx.fillRect(306, 30, 24, 8);
    ctx.fillStyle = '#bfe6f7';
    ctx.fillRect(314, 30, 4, 4);
    ctx.fillRect(320, 36, 3, 3);
  }

  /* 左岸码头：钓鱼人站的位置，明亮可见 -------------------------------------- */
  function drawDock() {
    // 立柱（伸进水里）
    for (const px of [10, 92]) {
      ctx.fillStyle = '#0c2138';
      ctx.fillRect(px, DOCK_Y + 6, 9, VIEW_H - DOCK_Y);
      ctx.fillStyle = '#16395c';
      ctx.fillRect(px, DOCK_Y + 6, 3, VIEW_H - DOCK_Y);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = PALETTE.foam;
      ctx.fillRect(px - 3, WATER_Y + 46, 15, 2);
      ctx.globalAlpha = 1;
    }
    // 桥面：深色底 + 上沿青蓝轮廓，和深色水面拉开层次
    ctx.fillStyle = '#0a1b2d';
    ctx.fillRect(0, DOCK_Y - 1, 118, 1);
    ctx.fillStyle = '#15304e';
    ctx.fillRect(0, DOCK_Y, 118, 10);
    ctx.fillStyle = '#2b4f78';
    ctx.fillRect(0, DOCK_Y, 118, 4);
    ctx.fillStyle = 'rgba(91, 231, 255, 0.32)';
    ctx.fillRect(0, DOCK_Y, 118, 1);
    ctx.fillStyle = '#0e2338';
    for (let x = 14; x < 118; x += 15) ctx.fillRect(x, DOCK_Y + 4, 1, 6);
    ctx.fillStyle = '#3ee6c4';
    ctx.fillRect(114, DOCK_Y + 2, 4, 2);
    // 桥头灯柱
    ctx.fillStyle = '#2c435f';
    ctx.fillRect(106, DOCK_Y - 40, 3, 40);
    const lamp = ctx.createRadialGradient(107, DOCK_Y - 44, 1, 107, DOCK_Y - 44, 26);
    lamp.addColorStop(0, 'rgba(255, 212, 121, 0.42)');
    lamp.addColorStop(1, 'rgba(255, 212, 121, 0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(80, DOCK_Y - 70, 54, 54);
    ctx.fillStyle = '#ffd479';
    ctx.fillRect(104, DOCK_Y - 48, 7, 7);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(106, DOCK_Y - 46, 3, 3);
  }

  /* 像素钓鱼人：亮色头发 / 外套 / 牛仔裤，站在码头上，一眼看清 --------------- */
  function drawAngler(model) {
    const { phase, rod } = model;
    const style = rodStyle(rod);
    const ax = 46;
    const feet = DOCK_Y;
    const bob = phase === 'reeling' && !reducedMotion ? Math.round(Math.sin(time * 16) * 1) : 0;
    const y = feet - 4 + bob;
    // 脚底投影
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#050b18';
    ctx.fillRect(ax - 2, feet - 1, 34, 2);
    ctx.globalAlpha = 1;
    // 腿（牛仔裤）
    ctx.fillStyle = '#3768a8';
    ctx.fillRect(ax + 6, y - 16, 7, 16);
    ctx.fillRect(ax + 17, y - 16, 7, 16);
    ctx.fillStyle = '#254c80';
    ctx.fillRect(ax + 6, y - 6, 7, 6);
    ctx.fillRect(ax + 17, y - 6, 7, 6);
    // 靴子
    ctx.fillStyle = '#eaf4ff';
    ctx.fillRect(ax + 4, y - 3, 10, 3);
    ctx.fillRect(ax + 16, y - 3, 11, 3);
    ctx.fillStyle = '#9db4cc';
    ctx.fillRect(ax + 4, y - 1, 10, 1);
    ctx.fillRect(ax + 16, y - 1, 11, 1);
    // 外套
    ctx.fillStyle = '#2fd8b8';
    ctx.fillRect(ax + 4, y - 34, 24, 19);
    ctx.fillStyle = '#3ee6c4';
    ctx.fillRect(ax + 4, y - 34, 24, 4);
    ctx.fillStyle = '#a8f7ff';
    ctx.fillRect(ax + 16, y - 30, 2, 12);
    // 围巾 + 右侧冷色轮廓光，暗夜里轮廓更利落
    ctx.fillStyle = '#ff7bd5';
    ctx.fillRect(ax + 5, y - 37, 22, 4);
    ctx.fillStyle = '#ffc2e8';
    ctx.fillRect(ax + 24, y - 36, 3, 2);
    ctx.fillStyle = '#a8f7ff';
    ctx.fillRect(ax + 28, y - 34, 1, 14);
    ctx.fillStyle = 'rgba(168, 247, 255, 0.55)';
    ctx.fillRect(ax + 24, y - 49, 1, 9);
    // 头
    ctx.fillStyle = '#ffd9b8';
    ctx.fillRect(ax + 8, y - 48, 16, 11);
    ctx.fillStyle = '#ffd479';
    ctx.fillRect(ax + 6, y - 53, 20, 6);
    ctx.fillRect(ax + 4, y - 51, 4, 4);
    ctx.fillStyle = '#fff0b8';
    ctx.fillRect(ax + 10, y - 53, 10, 2);
    // 眼睛与腮红
    ctx.fillStyle = '#0b1a2b';
    ctx.fillRect(ax + 18, y - 44, 2, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ax + 18, y - 44, 1, 1);
    ctx.fillStyle = '#ff9fd0';
    ctx.fillRect(ax + 13, y - 41, 3, 2);
    // 手臂（握竿那只手）
    const armAngle = phase === 'reeling' && !reducedMotion ? Math.round(Math.sin(time * 18) * 2) : 0;
    ctx.fillStyle = '#2fd8b8';
    ctx.fillRect(ax + 24, y - 30, 8, 5);
    ctx.fillRect(ax + 28, y - 32 - armAngle, 6, 5);
    ctx.fillStyle = '#ffd9b8';
    ctx.fillRect(ax + 32, y - 36 - armAngle, 5, 5);
    void style;

    // 鱼竿：从手的位置斜向右上，按档位画不同外形
    const handX = ax + 34;
    const handY = y - 35 - armAngle;
    let tipX = handX + 44;
    let tipY = handY - 56;
    const charge = model.charge || 0;
    const red = model.tug?.red || 0;
    if (phase === 'charging') {
      tipX -= 12 + charge * 8;
      tipY += 6 + charge * 4;
    } else if (phase === 'casting') {
      tipX += 10;
      tipY += 12;
    } else if (phase === 'bite') {
      tipY += 7 + Math.round(Math.sin(time * 24) * 2);
    } else if (phase === 'reeling') {
      tipX += 6 + red * 4;
      tipY += 14 + red * 14 + (reducedMotion ? 0 : Math.round(Math.sin(time * 30) * (1 + red * 2)));
    }
    const ctrlX = handX + (tipX - handX) * 0.45;
    const ctrlY = handY + (tipY - handY) * 0.35 - 6;

    function strokeRod(color, width, offset) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(Math.round(handX) + offset, Math.round(handY) + offset);
      ctx.quadraticCurveTo(Math.round(ctrlX) + offset, Math.round(ctrlY) + offset, Math.round(tipX) + offset, Math.round(tipY) + offset);
      ctx.stroke();
    }
    if (style.glow) {
      ctx.globalAlpha = 0.55 + Math.sin(time * 5) * 0.15;
      strokeRod(style.glow, 7, 0);
      ctx.globalAlpha = 1;
    }
    strokeRod(style.body, rod?.id === 'pixel' ? 3 : 2, 0);
    if (rod?.id === 'neon') strokeRod(style.edge, 1, -2);
    if (rod?.id === 'quantum') {
      strokeRod(style.edge, 1, 2);
      // 几何菱形装饰
      const dx = Math.round(handX + (tipX - handX) * 0.55);
      const dy = Math.round(handY + (tipY - handY) * 0.55);
      ctx.fillStyle = '#e6dcff';
      ctx.fillRect(dx - 2, dy - 2, 4, 4);
      ctx.fillStyle = '#6aa8ff';
      ctx.fillRect(dx - 1, dy - 1, 2, 2);
    }
    if (rod?.id === 'abyss') {
      strokeRod(style.edge, 1, -2);
      ctx.globalAlpha = 0.5 + Math.sin(time * 4) * 0.25;
      ctx.fillStyle = '#ffd479';
      ctx.fillRect(Math.round(tipX) - 2, Math.round(tipY) - 2, 4, 4);
      ctx.globalAlpha = 1;
    }
    if (rod?.id === 'pixel') {
      ctx.fillStyle = '#f0c27a';
      ctx.fillRect(Math.round(tipX) - 1, Math.round(tipY) - 1, 2, 2);
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(Math.round(handX) - 1, Math.round(handY) - 1, 9, 4);
    }
    // 握把
    ctx.fillStyle = style.grip;
    ctx.fillRect(Math.round(handX) - 3, Math.round(handY) - 2, 8, 5);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(handX) - 2.5, Math.round(handY) - 1.5, 6, 4);

    return { tipX, tipY };
  }

  function drawRodAndLine(model) {
    const tip = drawAngler(model);
    const { phase, bobber, rod, tug } = model;
    if (!bobber || phase === 'ready') return;
    const style = rodStyle(rod);
    const bx = Math.round(bobber.x);
    const by = Math.round(bobber.y);
    const danger = phase === 'reeling' ? (tug?.red || 0) >= 0.75 : false;
    const surge = phase === 'reeling' && (tug?.surgeLeft || 0) > 0;
    const wobble = danger && !reducedMotion ? Math.round(Math.sin(time * 42) * 2) : 0;
    const sag = phase === 'reeling' ? 6 + (tug?.red || 0) * 9 : phase === 'bite' ? 3 : 5;

    // 鱼线走位：先顺着竿尖向下落到水面附近，再贴水连到浮漂，不横穿夜景天际线
    const tipX = Math.round(tip.tipX);
    const tipY = Math.round(tip.tipY);
    const ctrlX = tipX + Math.round(Math.max(4, Math.min(16, (bx - tipX) * 0.12))) + wobble;
    const ctrlY = Math.round(Math.min(WATER_Y + sag + 4, by + 6));

    const drawLine = (color, width, alpha) => {
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by - 4);
      ctx.stroke();
    };
    // 深色描边让鱼线在水面和夜景前都清楚
    drawLine('#020a14', 3, 0.5);
    drawLine(danger || surge ? PALETTE.lineDanger : style.line, 1, 0.96);
    ctx.globalAlpha = 1;

    // 浮漂：像素轮廓 + 更大红白本体
    const sink = bobber.submerged ? 3 : 0;
    const bob = Math.round(Math.sin(time * 6) * 1);
    const py = by + sink + bob;
    ctx.fillStyle = '#020a14';
    ctx.fillRect(bx - 4, py - 11, 9, 11);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx - 3, py - 5, 7, 5);
    ctx.fillStyle = '#cfe6ff';
    ctx.fillRect(bx - 3, py - 1, 7, 1);
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(bx - 3, py - 9, 7, 4);
    ctx.fillStyle = '#ff8aa0';
    ctx.fillRect(bx - 2, py - 9, 2, 1);
    ctx.fillStyle = '#ffd479';
    ctx.fillRect(bx - 1, py - 11, 3, 2);

    // 水面涟漪：分段像素，随浮漂起伏拉开
    const ripple = (phase === 'reeling' || phase === 'bite') ? 1.5 : 1;
    const span = Math.round((8 + Math.sin(time * 4) * 2) * ripple);
    ctx.fillStyle = PALETTE.foam;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(bx - span, by + 2, span * 2 + 1, 1);
    ctx.fillRect(bx - span - 4, by + 4, 5, 1);
    ctx.fillRect(bx + span, by + 4, 5, 1);
    ctx.globalAlpha = 0.6;
    ctx.fillRect(bx - 2, by + 1, 5, 1);
    ctx.globalAlpha = 1;

    // 水花 / 气泡：咬钩、发力时从浮漂两侧溅起像素点
    const splash = phase === 'bite' ? 5 : phase === 'reeling' ? (surge ? 7 : 3) : 0;
    for (let i = 0; i < splash; i += 1) {
      const t = (time * (surge ? 11 : 7) + i * 0.37) % 1;
      const side = i % 2 ? 1 : -1;
      const sx = bx + side * (3 + Math.round(t * (10 + (i % 3) * 3)));
      const sy = by - 6 - Math.round(Math.sin(t * Math.PI) * (10 + (i % 2) * 4));
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#5be7ff' : '#cfe9ff';
      ctx.globalAlpha = 0.85 * (1 - t * 0.65);
      ctx.fillRect(sx, sy, i % 2 ? 2 : 1, i % 2 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  }

  function shade(color, amount) {
    const hex = String(color || '#ffffff').replace('#', '');
    const full = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex;
    const num = parseInt(full, 16);
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    const r = clamp(((num >> 16) & 255) * amount);
    const g = clamp(((num >> 8) & 255) * amount);
    const b = clamp((num & 255) * amount);
    return `rgb(${r}, ${g}, ${b})`;
  }

  // 像素鱼：暗轮廓 + 主色身体 + 腹鳍高光 + 鳍 + 眼睛，按 id 派生体型与条纹。
/* 特征鲜明的几种鱼改用专属像素剪影（水母 / 河豚 / 鱿鱼 / 蝠鲼 / 鲨鱼 / 小丑鱼），
   其余鱼继续用参数化鱼形；两者都走同一 setCell 像素格，密度一致。 */
const FISH_ART = {
  'glow-jelly': {
    palette: ['#7dffe8', '#3ee6c4', '#eaf3ff'],
    rows: [
      '....11111....',
      '...1111111...',
      '..113111311..',
      '..111111111..',
      '..122222221..',
      '...1111111...',
      '..2.2.2.2.2..',
      '...2.2.2.2...',
      '..2..2..2..2.'
    ]
  },
  'photon-lantern': {
    palette: ['#ffd479', '#5be7ff', '#eaf3ff'],
    rows: [
      '....11111....',
      '...1111111...',
      '..113111311..',
      '..111111111..',
      '..122222221..',
      '...1111111...',
      '..2.2.2.2.2..',
      '...2.2.2.2...',
      '..2..2..2..2.'
    ]
  },
  'soda-puffer': {
    palette: ['#ffd479', '#ff9f45', '#061423'],
    rows: [
      '..1..1..1..',
      '.111111111.',
      '.121111121.',
      '11113131111',
      '12111111121',
      '11113131111',
      '.121111121.',
      '.111111111.',
      '..1..1..1..'
    ]
  },
  'ghost-squid': {
    palette: ['#cfe6ff', '#b08cff', '#061423'],
    rows: [
      '...11111...',
      '..1111111..',
      '..1311131..',
      '..1111111..',
      '..1222221..',
      '..1111111..',
      '..2.2.2.2..',
      '..2.2.2.2..',
      '...2.2.2...'
    ]
  },
  'bsod-ray': {
    palette: ['#5be7ff', '#2f6bff', '#061423'],
    rows: [
      '.....111.....',
      '...1111111...',
      '.11112111111.',
      '1111111111111',
      '1311111111131',
      '...1222221...',
      '....1...1....',
      '.....1.1.....'
    ]
  },
  'abyss-ray': {
    palette: ['#b08cff', '#ff7bd5', '#061423'],
    rows: [
      '.....111.....',
      '...1111111...',
      '.11112111111.',
      '1111111111111',
      '1311111111131',
      '...1222221...',
      '....1...1....',
      '.....1.1.....'
    ]
  },
  'servo-shark': {
    palette: ['#8fa3b8', '#cfd8e3', '#061423'],
    rows: [
      '.......11....',
      '......1111...',
      '..1111111111.',
      '.111111111111',
      '.13111111111.',
      '.11111111111.',
      '..1.1.1.1....'
    ]
  },
  'neon-clown': {
    palette: ['#ff9f45', '#eaf3ff', '#061423'],
    rows: [
      '..11111...',
      '.1111111..',
      '113111311.',
      '111111111.',
      '112222111.',
      '.1111111..',
      '..1.1.1...'
    ]
  }
};

  /** 把字符网格像素画按 cell 大小画到 (x, y) 附近；facing=-1 时水平镜像 */
  function drawPixelGrid(art, x, y, facing = 1, cell = 1) {
    const rows = art.rows;
    const w = rows[0]?.length || 0;
    const ox = Math.round(x - (w * cell) / 2);
    const oy = Math.round(y - (rows.length * cell) / 2);
    for (let r = 0; r < rows.length; r += 1) {
      const line = rows[r];
      for (let c = 0; c < line.length; c += 1) {
        const ch = line[c];
        if (ch === '.' || ch === ' ') continue;
        const color = art.palette[Number(ch) - 1];
        if (!color) continue;
        ctx.fillStyle = color;
        const col = facing < 0 ? (w - 1 - c) : c;
        ctx.fillRect(ox + col * cell, oy + r * cell, cell, cell);
      }
    }
  }

  function drawFishShape(entry, rarity, x, y, facing, wig, boost = 1) {
    const fishArt = FISH_ART[entry?.id];
    if (fishArt) {
      drawPixelGrid(fishArt, x, y, facing, Math.max(1, Math.round(boost * 3)));
      return;
    }
    const color = RARITY_COLORS[rarity] || PALETTE.white;
    const seed = hashString(entry?.id || 'fish');
    // 体型跟着图鉴里的体长走：小杂鱼小，大肥鱼真的很大。
    const scale = Math.min(3.4, Math.max(0.9, (entry?.len?.[1] || 24) / 40) * boost);
    const bodyW = Math.round((16 + (seed % 6) * 2) * scale);
    const bodyH = Math.round((9 + (seed % 4)) * scale);
    const half = Math.floor(bodyW / 2);
    const top = y - Math.floor(bodyH / 2);
    const unit = Math.max(1, Math.round(scale));
    const tailSwing = Math.round(Math.sin(wig) * 2);
    const dir = facing >= 0 ? 1 : -1;
    const outline = shade(color, 0.42);
    const belly = shade(color, 1.55);

    // 尾巴
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.moveTo(x - dir * (half - 1), y);
    ctx.lineTo(x - dir * (half + 3 + unit * 2), y - Math.round(3 * scale) - tailSwing);
    ctx.lineTo(x - dir * (half + 3 + unit * 2), y + Math.round(3 * scale) + tailSwing);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(color, 0.78);
    ctx.beginPath();
    ctx.moveTo(x - dir * (half - 1), y);
    ctx.lineTo(x - dir * (half + 2 + unit * 2), y - unit - tailSwing);
    ctx.lineTo(x - dir * (half + 2 + unit * 2), y + unit + tailSwing);
    ctx.closePath();
    ctx.fill();

    // 背鳍
    ctx.fillStyle = shade(color, 0.7);
    ctx.beginPath();
    ctx.moveTo(x - dir * 3, top - 1);
    ctx.lineTo(x + dir * 2, top - Math.round(5 * scale));
    ctx.lineTo(x + dir * 5, top - 1);
    ctx.closePath();
    ctx.fill();

    // 身体：逐行内缩成椭圆轮廓（轮廓色 → 主色 → 腹部高光）
    const rowInset = (row, extra = 0) => {
      const t = Math.abs((row + 0.5) / bodyH - 0.5) * 2;
      return Math.round(t * t * (bodyH * 0.42)) + extra;
    };
    ctx.fillStyle = outline;
    for (let row = -1; row <= bodyH; row += 1) {
      const inset = rowInset(Math.min(bodyH - 1, Math.max(0, row)), 1);
      ctx.fillRect(x - half + inset, top + row, bodyW - inset * 2, 1);
    }
    ctx.fillStyle = color;
    for (let row = 0; row < bodyH; row += 1) {
      const inset = rowInset(row);
      ctx.fillRect(x - half + inset, top + row, bodyW - inset * 2, 1);
    }
    const bellyStart = Math.floor(bodyH * 0.58);
    ctx.fillStyle = belly;
    for (let row = bellyStart; row < bodyH - 1; row += 1) {
      const inset = rowInset(row, 1);
      ctx.fillRect(x - half + inset, top + row, bodyW - inset * 2, 1);
    }

    // 条纹
    if (seed % 3 === 0) {
      ctx.fillStyle = shade(color, 0.62);
      for (let i = 0; i < 3; i += 1) {
        ctx.fillRect(x - half + 3 + i * 4, top + 1, 1, bodyH - 2);
      }
    }

    // 胸鳍
    ctx.fillStyle = shade(color, 0.55);
    ctx.fillRect(x - dir * 2, y + 1, dir * 4, 2);

    // 眼睛
    const eyeX = x + dir * (half - Math.max(3, Math.round(4 * scale)));
    const eyeY = y - Math.round(bodyH * 0.12);
    ctx.fillStyle = '#f6fbff';
    ctx.fillRect(eyeX, eyeY, unit, unit);
    ctx.fillStyle = '#05070d';
    ctx.fillRect(eyeX, eyeY, Math.max(1, unit - 1), unit);
    ctx.fillStyle = '#05070d';
    ctx.fillRect(x + dir * (half - 1), y + 1, dir, 1);

    if (rarity === 'exotic' || rarity === 'legend') {
      ctx.globalAlpha = 0.22 + Math.sin(wig * 0.5) * 0.06;
      ctx.fillStyle = color;
      ctx.fillRect(x - half - 3, top - 3, bodyW + 6, bodyH + 6);
      ctx.globalAlpha = 1;
    }
  }

/* 电子垃圾专属像素图标：每件渔获各有自己的小像素画（1 格 = 1 逻辑像素，
   与鱼共用同一像素密度；展示弹窗里等比放大，不引入 emoji / 位图）。 */
const JUNK_ART = {
  'dead-mouse': {
    palette: ['#cfd8e3', '#26384d', '#ff5c7a'],
    rows: [
      '..111111..',
      '.11111111.',
      '.12212211.',
      '.12212211.',
      '.11111111.',
      '.12111121.',
      '.11111111.',
      '..1....1..'
    ]
  },
  'expired-token': {
    palette: ['#ffd479', '#8a6a25', '#061423'],
    rows: [
      '..1111111..',
      '.112222211.',
      '.121212121.',
      '.122222221.',
      '.121212121.',
      '.112222211.',
      '..1111111..',
      '....131....'
    ]
  },
  'bsod-keycap': {
    palette: ['#2f6bff', '#5b9bff', '#eaf3ff'],
    rows: [
      '.1111111.',
      '.1222221.',
      '.1232321.',
      '.1222221.',
      '.1212121.',
      '.1222221.',
      '.1111111.'
    ]
  },
  'swollen-battery': {
    palette: ['#8fa3b8', '#cfd8e3', '#3ee6c4'],
    rows: [
      '....11.....',
      '...1111....',
      '.111111111.',
      '.122222221.',
      '.123333321.',
      '.122222221.',
      '.123333321.',
      '.111111111.'
    ]
  },
  'moldy-cookie': {
    palette: ['#a8763e', '#d9a05b', '#6fbf73'],
    rows: [
      '..111111...',
      '.12222211..',
      '.123322222.',
      '.122232221.',
      '.122222221.',
      '.123222211.',
      '..1111111..'
    ]
  },
  'mystery-usb': {
    palette: ['#8fa3b8', '#eaf3ff', '#ff7bd5'],
    rows: [
      '....111111.',
      '....122221.',
      '.111111111.',
      '.122222221.',
      '.122332221.',
      '.122222221.',
      '.111111111.'
    ]
  },
  'single-earbud': {
    palette: ['#eaf3ff', '#b9c7d8'],
    rows: [
      '...1111...',
      '..122221..',
      '..122221..',
      '..122221..',
      '...1221...',
      '...121....',
      '...11.....',
      '...1......'
    ]
  },
  'weedy-hdd': {
    palette: ['#8fa3b8', '#cfd8e3', '#3ee6c4'],
    rows: [
      '...3..3...',
      '..33.33...',
      '.11111111.',
      '.12222221.',
      '.12333321.',
      '.12222221.',
      '.11111111.',
      '..333333..'
    ]
  },
  'intern-badge': {
    palette: ['#5be7ff', '#eaf3ff', '#8fa3b8'],
    rows: [
      '....11...',
      '...1111..',
      '.11111111',
      '.12222221',
      '.12333221',
      '.12222221',
      '.11111111'
    ]
  },
  'lost-404': {
    palette: ['#8fa3b8', '#dbe7f5', '#061423'],
    rows: [
      '.1111111.',
      '.1222221.',
      '.1232321.',
      '.1222221.',
      '.1232321.',
      '.1222221.',
      '.1222.21.'
    ]
  },
  'todo-note': {
    palette: ['#ffd479', '#fff0b8', '#a8763e'],
    rows: [
      '.11111111.',
      '.122222221',
      '.121111221',
      '.122222221',
      '.121112221',
      '.122222211',
      '.1111111..'
    ]
  },
  'rubber-duck': {
    palette: ['#ffd479', '#ff9f45', '#061423'],
    rows: [
      '...11.....',
      '..1111....',
      '..1311....',
      '..111111..',
      '.11111111.',
      '.11111111.',
      '..111111..'
    ]
  }
};

  function drawJunkShape(entry, x, y) {
    const art = JUNK_ART[entry?.id];
    if (art) {
      const rows = art.rows;
      const ox = Math.round(x - (rows[0]?.length || 0) / 2);
      const oy = Math.round(y - rows.length / 2);
      ctx.fillStyle = PALETTE.gray;
      for (let r = 0; r < rows.length; r += 1) {
        const line = rows[r];
        for (let c = 0; c < line.length; c += 1) {
          const ch = line[c];
          if (ch === '.' || ch === ' ') continue;
          const color = art.palette[Number(ch) - 1];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect(ox + c, oy + r, 1, 1);
        }
      }
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillRect(x - 1, oy - 2, 1, 2);
      ctx.globalAlpha = 1;
      return;
    }
    const seed = hashString(entry?.id || 'junk');
    ctx.fillStyle = PALETTE.gray;
    if ((seed & 3) === 0) {
      ctx.fillRect(x - 4, y - 3, 8, 5);
      ctx.fillRect(x - 6, y - 4, 2, 4);
      ctx.fillStyle = PALETTE.red;
      ctx.fillRect(x - 6, y - 5, 1, 1);
    } else if ((seed & 3) === 1) {
      ctx.fillRect(x - 2, y - 5, 5, 9);
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillRect(x - 2, y + 2, 5, 2);
    } else if ((seed & 3) === 2) {
      ctx.fillRect(x - 4, y - 4, 9, 6);
      ctx.fillStyle = '#05070d';
      ctx.fillRect(x - 3, y - 3, 7, 4);
      ctx.fillStyle = PALETTE.cyan;
      ctx.fillRect(x - 2, y - 2, 5, 1);
    } else {
      ctx.fillRect(x - 3, y - 3, 7, 6);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(x - 1, y - 1, 3, 2);
    }
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillRect(x - 1, y - 7, 1, 2);
    ctx.globalAlpha = 1;
  }

  function drawCatchFish(model) {
    const { fish, phase, tug } = model;
    if (!fish || (phase !== 'bite' && phase !== 'reeling')) return;
    const pos = tug ? tug.pos : 0.5;
    const x = 150 + pos * 190;
    const y = WATER_Y + 44 + Math.sin(time * 3) * 4;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rarityColor = RARITY_COLORS[fish.rarity] || PALETTE.cyan;
    // 像素声呐底块：深色分层衬底，把鱼影从深水里托出来
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#020b16';
    ctx.fillRect(rx - 28, ry - 10, 56, 20);
    ctx.fillRect(rx - 22, ry - 16, 44, 32);
    ctx.fillRect(rx - 14, ry - 20, 28, 40);
    ctx.globalAlpha = 1;
    // 四角像素括号 + 中心柔光（轻微）
    ctx.strokeStyle = rarityColor;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1;
    const br = 30;
    ctx.beginPath();
    ctx.moveTo(rx - br, ry - 10); ctx.lineTo(rx - br, ry - 20); ctx.lineTo(rx - br + 8, ry - 20);
    ctx.moveTo(rx + br, ry - 10); ctx.lineTo(rx + br, ry - 20); ctx.lineTo(rx + br - 8, ry - 20);
    ctx.moveTo(rx - br, ry + 10); ctx.lineTo(rx - br, ry + 20); ctx.lineTo(rx - br + 8, ry + 20);
    ctx.moveTo(rx + br, ry + 10); ctx.lineTo(rx + br, ry + 20); ctx.lineTo(rx + br - 8, ry + 20);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (fish.kind === 'junk') {
      drawJunkShape(fish.entry, rx, ry);
      if (phase === 'reeling' && tug) drawStruggleCue(rx, ry, tug, rarityColor, 20);
      return;
    }
    const facing = tug ? (tug.dir > 0 ? 1 : -1) : 1;
    const halo = ctx.createRadialGradient(rx, ry, 2, rx, ry, 38);
    halo.addColorStop(0, rarityColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.24 + Math.sin(time * 4) * 0.05;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(rx, ry, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawFishShape(fish.entry, fish.rarity, rx, ry, facing, time * 6, phase === 'reeling' ? 1.35 : 1.15);
    if (phase === 'reeling' && tug) drawStruggleCue(rx, ry, tug, rarityColor, 28);
    if (phase === 'bite') {
      ctx.globalAlpha = 0.65 + Math.sin(time * 10) * 0.2;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rx, ry, 18 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      for (let i = 0; i < 4; i += 1) {
        const ang = time * 2 + i * Math.PI / 2;
        ctx.fillRect(rx + Math.round(Math.cos(ang) * 24) - 1, ry + Math.round(Math.sin(ang) * 18) - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    // 水中气泡：像素小点往上飘，收线 / 发力时更密
    const bubbleCount = phase === 'reeling' ? ((tug?.surgeLeft || 0) > 0 ? 8 : 5) : 3;
    ctx.fillStyle = '#cfe9ff';
    for (let i = 0; i < bubbleCount; i += 1) {
      const drift = ((time * 18 + i * 11) % 30);
      const bxp = rx - 20 + ((i * 13 + Math.round(time * 6)) % 40);
      const byp = ry + 10 - drift;
      ctx.globalAlpha = 0.25 + (i % 3) * 0.13;
      ctx.fillRect(Math.round(bxp), Math.round(byp), i % 2 ? 2 : 1, i % 2 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  }

  function drawStruggleCue(rx, ry, tug, color, radius) {
    const dir = (tug.dir || 1) >= 0 ? 1 : -1;
    const surge = (tug.surgeLeft || 0) > 0;
    const pulse = 0.55 + Math.sin(time * 16) * 0.25;
    // 冲刺方向：像素箭头 + 速度残影
    ctx.globalAlpha = surge ? 0.95 : 0.6;
    ctx.fillStyle = surge ? PALETTE.gold : color;
    const ax = rx + dir * (radius + 8 + Math.round(pulse * 4));
    ctx.fillRect(ax, ry - 6, 4, 12);
    ctx.fillRect(ax + dir * 4, ry - 4, 4, 8);
    ctx.fillRect(ax + dir * 8, ry - 2, 4, 4);
    if (surge) {
      ctx.fillRect(rx - dir * (radius + 2), ry - 9, 9, 2);
      ctx.fillRect(rx - dir * (radius + 6), ry - 1, 12, 2);
      ctx.fillRect(rx - dir * (radius + 2), ry + 7, 9, 2);
    }
    ctx.globalAlpha = 1;
  }

  function draw(model) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.setTransform(1, 0, 0, 1, Math.round(shakeX), Math.round(shakeY));

    drawSky();
    drawSkyline(skylineFar, PALETTE.cityFar, 0.9);
    drawSkyline(skylineNear, PALETTE.city, 1);
    drawWater(model.accent || PALETTE.mint, model.tide?.id);
    if (model.fish) drawCatchFish(model);
    drawDock();
    drawRodAndLine(model);
    drawParticles();

    // 白闪
    if (flashAlpha > 0) {
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = flashColor || PALETTE.white;
      ctx.fillRect(-8, -8, VIEW_W + 16, VIEW_H + 16);
      ctx.globalAlpha = 1;
    }
    // 边缘红晕（红条拉满 / 断线）
    if (vignette > 0) {
      ctx.globalAlpha = vignette * 0.55;
      ctx.strokeStyle = PALETTE.red;
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, VIEW_W, VIEW_H);
      ctx.globalAlpha = 1;
    }
    // 舞台边框
    ctx.strokeStyle = 'rgba(168, 247, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, VIEW_W - 1, VIEW_H - 1);
  }

  let lastModel = null;
  function step(dt, model) {
    lastModel = model || null;
    const frame = Math.min(0.05, Math.max(0, dt || 0));
    time += frame;
    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - frame * 1000);
      const ratio = shakeDur > 0 ? shakeTime / shakeDur : 0;
      const amp = shakeAmp * ratio * ratio;
      shakeX = (Math.random() * 2 - 1) * amp;
      shakeY = (Math.random() * 2 - 1) * amp;
      if (shakeTime === 0) {
        shakeX = 0;
        shakeY = 0;
      }
    }
    if (flashTime > 0) {
      flashTime = Math.max(0, flashTime - frame * 1000);
      flashAlpha = flashDur > 0 ? (flashTime / flashDur) * 0.5 : 0;
    } else {
      flashAlpha = 0;
    }
    if (vignetteTime > 0) {
      vignetteTime = Math.max(0, vignetteTime - frame * 1000);
      vignette = vignetteTime > 0 ? Math.min(1, vignetteTime / 300) : 0;
    } else {
      vignette = 0;
    }
    updateParticles(frame);
    if (model && model.phase === 'waiting' && Math.random() < frame * 0.6) {
      emit('bubble', { x: 40 + Math.random() * 300, y: WATER_Y + 70 });
    }
    draw(model || {});
  }

  return {
    emit,
    step,
    draw,
    drawCreaturePortrait,
    drawCreatureIcon,
    shake(amp = 2, dur = 120) {
      if (reducedMotion || !shakeEnabled) return;
      shakeAmp = Math.max(shakeAmp * (shakeTime > 0 ? 0.4 : 0), amp);
      shakeDur = dur;
      shakeTime = dur;
    },
    flash(color = PALETTE.white, dur = 120) {
      if (reducedMotion) return;
      flashColor = color;
      flashDur = dur;
      flashTime = dur;
      flashAlpha = 0.5;
    },
    dangerVignette() {
      if (reducedMotion) return;
      vignetteTime = 160;
      vignette = 1;
    },
    setReduced(value) {
      reducedMotion = Boolean(value);
      if (reducedMotion) {
        shakeAmp = 0;
        shakeTime = 0;
        shakeX = 0;
        shakeY = 0;
        flashAlpha = 0;
        vignette = 0;
      }
    },
    setShakeEnabled(value) {
      shakeEnabled = Boolean(value);
      if (!shakeEnabled) {
        shakeAmp = 0;
        shakeTime = 0;
        shakeX = 0;
        shakeY = 0;
      }
    },
    setLowFps(value) {
      lowFps = Boolean(value);
    },
    resetParticles() {
      particles = [];
    },
    get state() {
      return {
        particles: particles.length,
        particleLimit: particleLimit(),
        shakeX,
        shakeY,
        shakeActive: shakeTime > 0,
        reduced: reducedMotion,
        flashAlpha,
        vignette,
        rodId: lastModel?.rod?.id || 'pixel',
        rodLine: rodStyle(lastModel?.rod).line
      };
    }
  };
}
