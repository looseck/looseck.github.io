/* ==========================================================================
   Module: cyber-fishing-render (霓虹钓手 · Canvas 2D 像素渲染)
   --------------------------------------------------------------------------
   逻辑画布 384×216、关闭平滑、硬边缘像素；背景 / 水面 / 浮漂 / 鱼线 /
   24 条鱼与电子垃圾的程序化像素绘制、粒子系统（水滴 / 涟漪 / 气泡 / 火花 /
   金粉 / 浮字）、屏幕震动（只偏移画布）与白闪 / 边缘红晕。
   ========================================================================== */

export const VIEW_W = 384;
export const VIEW_H = 216;
const WATER_Y = 108;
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

const RARITY_COLORS = {
  common: '#cfe6ff',
  rare: '#5be7ff',
  epic: '#b08cff',
  legend: '#ffd479',
  exotic: '#ff7bd5',
  junk: '#8fa3b8'
};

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
  const ctx = canvas.getContext('2d');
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

  function drawWater(accent, tideId) {
    ctx.fillStyle = PALETTE.waterTop;
    ctx.fillRect(0, WATER_Y, VIEW_W, 30);
    ctx.fillStyle = PALETTE.waterMid;
    ctx.fillRect(0, WATER_Y + 30, VIEW_W, 40);
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.fillRect(0, WATER_Y + 70, VIEW_W, VIEW_H - WATER_Y - 70);

    // 水面波光
    const rows = reducedMotion ? 1 : 2;
    for (let r = 0; r < rows; r += 1) {
      ctx.globalAlpha = 0.25 - r * 0.08;
      ctx.fillStyle = PALETTE.cyan;
      for (let x = 0; x < VIEW_W; x += 12) {
        const wave = Math.sin((x + time * 40) * 0.08 + r) * 1.4;
        ctx.fillRect(x, Math.round(WATER_Y + 2 + r * 5 + wave), 8, 1);
      }
      ctx.globalAlpha = 1;
    }

    // 水下剪影
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#0b2136';
    for (let i = 0; i < 6; i += 1) {
      const x = 20 + i * 62 + Math.sin(time * 0.6 + i) * 3;
      const h = 18 + (i % 3) * 9;
      ctx.fillRect(Math.round(x), VIEW_H - h - 6, 5, h);
      ctx.fillRect(Math.round(x - 3), VIEW_H - h - 18, 11, 3);
    }
    ctx.globalAlpha = 1;

    // 潮汐色带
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
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = accent;
    ctx.fillRect(0, WATER_Y - 1, VIEW_W, 1);
    ctx.globalAlpha = 1;
  }

  function drawPerch() {
    // 右岸堤台
    ctx.fillStyle = '#0a1626';
    ctx.fillRect(286, 188, VIEW_W - 286, VIEW_H - 188);
    ctx.fillStyle = '#0e2138';
    ctx.fillRect(286, 188, VIEW_W - 286, 3);
    ctx.fillStyle = '#081322';
    for (let x = 292; x < VIEW_W; x += 18) ctx.fillRect(x, 191, 1, VIEW_H - 191);
    // 栏杆
    ctx.fillStyle = '#122a45';
    ctx.fillRect(298, 176, 2, 14);
    ctx.fillRect(300, 176, 84, 2);

    // 提灯暖光（径向渐变，避免出现一块实心圆）
    const glow = ctx.createRadialGradient(330, 170, 1, 330, 170, 34);
    glow.addColorStop(0, 'rgba(255, 212, 121, 0.3)');
    glow.addColorStop(0.45, 'rgba(255, 179, 92, 0.12)');
    glow.addColorStop(1, 'rgba(255, 179, 92, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(296, 136, 68, 68);
    // 水面灯影
    ctx.globalAlpha = 0.16 + Math.sin(time * 1.6) * 0.04;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(318, 150, 2, 10);
    ctx.fillRect(326, 156, 2, 16);
    ctx.fillRect(334, 148, 2, 12);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#2a1f12';
    ctx.fillRect(328, 166, 5, 4);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(329, 167, 3, 2);

    // 钓鱼人剪影：斗笠 + 身子 + 手臂
    ctx.fillStyle = '#060d18';
    ctx.fillRect(344, 178, 9, 12);
    ctx.fillRect(352, 170, 3, 9);
    ctx.fillStyle = '#0b1526';
    ctx.beginPath();
    ctx.moveTo(336, 172);
    ctx.lineTo(349, 164);
    ctx.lineTo(362, 172);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cdd8e6';
    ctx.globalAlpha = 0.35;
    ctx.fillRect(348, 173, 1, 1);
    ctx.globalAlpha = 1;
  }

  function drawRodAndLine(model) {
    const { phase, bobber, rod, reel, band } = model;
    const tipX = 356;
    const tipY = 168;
    const bend = phase === 'charging' ? 8 + (model.charge || 0) * 10 : phase === 'reeling' ? 6 + (reel?.tension || 0) * 12 : 4;
    ctx.strokeStyle = '#7f8ea3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(372, 200);
    ctx.quadraticCurveTo(366, 180, tipX, tipY + bend * 0.2);
    ctx.stroke();
    ctx.strokeStyle = accentLine(rod);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(372, 200);
    ctx.quadraticCurveTo(366, 180, tipX, tipY);
    ctx.stroke();

    if (!bobber || phase === 'ready') return;

    const bx = Math.round(bobber.x);
    const by = Math.round(bobber.y);
    const tension = reel ? reel.tension : 0;
    const danger = tension >= 0.75;
    const wanders = danger && !reducedMotion ? Math.sin(time * 40) * 1.5 : 0;
    ctx.strokeStyle = danger ? PALETTE.lineDanger : PALETTE.line;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.quadraticCurveTo((tipX + bx) / 2 + wanders, Math.min(tipY, by) + 6 + (phase === 'reeling' ? tension * 10 : 0), bx, by);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 浮漂：红白像素
    const sink = bobber.submerged ? 3 : 0;
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(bx - 1, by - 4 + sink, 3, 4);
    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(bx - 1, by - 6 + sink, 3, 3);
    if (band && phase !== 'reeling') {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = RARITY_COLORS.common;
      ctx.fillRect(bx - 1, by + 2, 3, 1);
      ctx.globalAlpha = 1;
    }
  }

  function accentLine(rod) {
    if (!rod) return PALETTE.cyan;
    if (rod.id === 'abyss') return PALETTE.purple;
    if (rod.id === 'quantum') return PALETTE.cyan;
    if (rod.id === 'neon') return PALETTE.mint;
    return '#9fb0c6';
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
  function drawFishShape(entry, rarity, x, y, facing, wig) {
    const color = RARITY_COLORS[rarity] || PALETTE.white;
    const seed = hashString(entry?.id || 'fish');
    // 体型跟着图鉴里的体长走：小杂鱼小，大肥鱼真的很大。
    const scale = Math.min(2.7, Math.max(0.9, (entry?.len?.[1] || 24) / 40));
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

  function drawJunkShape(entry, x, y) {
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
    const { fish, phase, reel } = model;
    if (!fish || (phase !== 'bite' && phase !== 'reeling')) return;
    const pos = reel ? reel.fishPos : 0.5;
    const x = 60 + pos * 250;
    const y = WATER_Y + 34 + Math.sin(time * 3) * 3;
    if (fish.kind === 'junk') {
      drawJunkShape(fish.entry, Math.round(x), Math.round(y));
      return;
    }
    const facing = reel ? (reel.fishDir > 0 ? 1 : -1) : 1;
    drawFishShape(fish.entry, fish.rarity, Math.round(x), Math.round(y), facing, time * 6);
    // 咬钩提示圈
    if (phase === 'bite') {
      ctx.globalAlpha = 0.5 + Math.sin(time * 10) * 0.2;
      ctx.strokeStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(Math.round(x), Math.round(y), 14 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawTargetZone(model) {
    const { phase, reel, fish } = model;
    if (phase !== 'reeling' || !reel) return;
    const safety = model.safety || 0.22;
    const y = WATER_Y + 60;
    const h = 10;
    ctx.fillStyle = 'rgba(168, 247, 255, 0.14)';
    ctx.fillRect(44, y - h / 2, 296, h);
    ctx.strokeStyle = 'rgba(168, 247, 255, 0.3)';
    ctx.strokeRect(44.5, y - h / 2 + 0.5, 295, h - 1);
    // 钩子位置
    const hookX = 44 + reel.hookPos * 296;
    ctx.fillStyle = PALETTE.mint;
    ctx.fillRect(Math.round(hookX) - 1, y - 8, 3, 16);
    // 鱼位置
    const fishX = 44 + reel.fishPos * 296;
    const fishColor = RARITY_COLORS[fish?.rarity] || PALETTE.red;
    ctx.fillStyle = fishColor;
    ctx.fillRect(Math.round(fishX) - 2, y - 5, 5, 10);
    // 覆盖区（重叠即涨进度）
    const left = 44 + Math.max(0, reel.fishPos - safety) * 296;
    const right = 44 + Math.min(1, reel.fishPos + safety) * 296;
    ctx.fillStyle = 'rgba(62, 230, 196, 0.16)';
    ctx.fillRect(Math.round(left), y - h / 2 + 1, Math.round(right - left), h - 2);
  }

  function draw(model) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.setTransform(1, 0, 0, 1, Math.round(shakeX), Math.round(shakeY));

    // 天空
    ctx.fillStyle = PALETTE.skyTop;
    ctx.fillRect(-8, -8, VIEW_W + 16, WATER_Y + 8);
    ctx.fillStyle = PALETTE.skyMid;
    ctx.fillRect(-8, 40, VIEW_W + 16, 40);
    ctx.fillStyle = PALETTE.skyLow;
    ctx.fillRect(-8, 70, VIEW_W + 16, WATER_Y - 60);
    // 星星
    for (let i = 0; i < 26; i += 1) {
      const x = Math.round(rand01(i * 3.7) * VIEW_W);
      const y = Math.round(rand01(i * 7.1) * 70);
      ctx.globalAlpha = 0.25 + rand01(i * 1.3) * 0.5;
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(x, y, 1, 1);
      ctx.globalAlpha = 1;
    }
    drawSkyline(skylineFar, PALETTE.cityFar, 0.9);
    drawSkyline(skylineNear, PALETTE.city, 1);

    drawWater(model.accent || PALETTE.mint, model.tide?.id);

    drawPerch();
    if (model.fish) drawCatchFish(model);
    drawRodAndLine(model);
    drawTargetZone(model);
    drawParticles();

    // 白闪
    if (flashAlpha > 0) {
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = flashColor || PALETTE.white;
      ctx.fillRect(-8, -8, VIEW_W + 16, VIEW_H + 16);
      ctx.globalAlpha = 1;
    }
    // 边缘红晕（断线）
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

  function step(dt, model) {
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
        vignette
      };
    }
  };
}
