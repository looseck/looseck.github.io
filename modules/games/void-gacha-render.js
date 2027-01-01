/* ============================================================================
 * 赛博垃圾桶 · 16-bit 像素舞台（Canvas 2D 像素矩阵）
 * 低分辨率虚拟像素网格（约 160 宽）× 整数缩放 S × imageSmoothingEnabled=false。
 * 场景：像素废品站角落（墙板 / 管道 / 垃圾堆 / 信号灯 / 地板 / 危险线）
 * 主体：16×16 像素垃圾桶（桶盖可弹开、闭眼打盹 + Zzz、睁眼 / 抖动 / 盖微弹）
 * 状态机：idle / charge / open / shock
 * ========================================================================== */
import { binRows, BIN_PALETTES } from './void-gacha-art.js';

const RARITY_COLOR = {
  N: '#7A8494',
  R: '#38BDF8',
  SR: '#C084FC',
  SSR: '#FFCC33',
  UR: '#FF3366'
};
const RARITY_ALT = {
  N: '#E6F1D8',
  R: '#00FFCC',
  SR: '#FF7BD5',
  SSR: '#FFF3B0',
  UR: '#00FFCC'
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createStage(canvas, options = {}) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let reduced = Boolean(options.reduced);
  let skin = options.skin === 'gold' ? 'gold' : 'default';
  let W = 0;
  let H = 0;
  let GW = 160;
  let GH = 90;
  let S = 1;
  let floorY = 72;
  let binK = 2;
  let binX = 0;
  let lampX = 0;
  let lampY = 4;
  let running = false;
  let raf = 0;
  let lastTs = 0;
  let disposed = false;
  let time = 0;
  let state = 'idle';
  let stateUntil = 0;
  let shakeUntil = 0;
  let nextIdleAt = 1800;
  let idleEvent = '';
  let idleEventUntil = 0;
  let bgCanvas = null;
  const openRows = binRows('open');
  const closedRows = binRows('closed');
  const sparks = [];
  const boxes = [];
  const beams = [];
  const confetti = [];
  const MAX_PARTICLES = 90;

  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  function drawRows(rows, x0, y0, k, pal, rowFrom = 0, rowTo = rows.length, xShift = 0) {
    for (let y = rowFrom; y < rowTo; y += 1) {
      const row = rows[y];
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') { x += 1; continue; }
        let run = 1;
        while (x + run < row.length && row[x + run] === ch) run += 1;
        const color = pal[ch] || '#FF00FF';
        px(x0 + (x + xShift) * k, y0 + y * k, run * k, k, color);
        x += run;
      }
    }
  }

  /* ------------------------------------------------------------------ 背景 */
  function paintBackground() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = GW;
    bgCanvas.height = GH;
    const b = bgCanvas.getContext('2d');
    const r = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
    const rand = rng(0xC0FFEE);

    // 暗墙
    r(0, 0, GW, GH, '#0B0F14');
    // 墙板分块（像素网格）
    for (let y = 0; y < floorY; y += 16) {
      for (let x = 0; x < GW; x += 24) {
        const shade = ((x / 24 + y / 16) % 2 === 0) ? '#0D1219' : '#0B0F14';
        r(x, y, 24, 16, shade);
        r(x, y, 24, 1, '#101722');
        r(x, y, 1, 16, '#101722');
        // 铆钉
        r(x + 2, y + 2, 1, 1, '#232F3E');
        r(x + 21, y + 13, 1, 1, '#1B2634');
      }
    }
    // 墙面像素尘埃 / 星点
    for (let i = 0; i < 26; i += 1) {
      const dx = Math.floor(rand() * GW);
      const dy = Math.floor(rand() * Math.max(1, floorY - 4));
      const c = rand() > 0.6 ? '#1B2634' : '#16202C';
      r(dx, dy, 1, 1, c);
    }

    // 左侧竖管
    const pipeTop = 0;
    const pipeBottom = floorY + 2;
    r(7, pipeTop, 8, pipeBottom, '#121821');
    r(8, pipeTop, 2, pipeBottom, '#232F3E'); // 硬边高光
    r(13, pipeTop, 2, pipeBottom, '#070A0E');
    for (let y = 8; y < pipeBottom; y += 18) {
      r(6, y, 10, 2, '#1B2634');
      r(6, y, 10, 1, '#2F3E50');
      r(8, y + 3, 1, 1, '#3A5F2C');
    }
    // 阀门手轮
    const valveY = Math.max(16, Math.floor(floorY * 0.42));
    r(9, valveY - 4, 4, 9, '#1B2634');
    r(10, valveY - 3, 2, 7, '#2B7F99');
    r(8, valveY - 1, 6, 3, '#2A3646');
    r(10, valveY, 2, 1, '#0B0F14');

    // 右上横管 + 弯头
    const hy = 9;
    r(Math.floor(GW * 0.5), hy, Math.ceil(GW * 0.5), 7, '#121821');
    r(Math.floor(GW * 0.5), hy + 1, Math.ceil(GW * 0.5), 1, '#232F3E');
    r(Math.floor(GW * 0.5), hy + 5, Math.ceil(GW * 0.5), 2, '#070A0E');
    for (let x = Math.floor(GW * 0.5) + 10; x < GW; x += 26) {
      r(x, hy - 1, 3, 9, '#1B2634');
      r(x, hy - 1, 3, 1, '#2F3E50');
    }
    const dropX = Math.max(12, GW - 18);
    r(dropX, hy + 7, 6, Math.max(0, floorY - hy - 7), '#121821');
    r(dropX + 1, hy + 7, 1, Math.max(0, floorY - hy - 7), '#232F3E');
    r(dropX, floorY - 14, 8, 4, '#1B2634');
    r(dropX + 1, floorY - 13, 2, 2, '#2B7F99');

    // 右侧垃圾堆（阶梯像素块）
    const pileBase = floorY + 2;
    const pileX = Math.floor(GW * 0.72);
    for (let i = 0; i < 7; i += 1) {
      const bw = Math.max(6, Math.floor(GW * 0.06) - i);
      const bh = 4 + i * 2;
      const x = Math.min(GW - bw - 2, pileX + i * 5);
      r(x, pileBase - bh, bw, bh, i % 2 === 0 ? '#151E29' : '#121821');
      r(x, pileBase - bh, bw, 1, '#1E2A38');
      r(x + 1, pileBase - bh + 1, 1, 1, i % 3 === 0 ? '#256B82' : '#2A3646');
    }
    // 垃圾袋（黑块 + 高光）
    const bagX = Math.max(4, GW - 52);
    r(bagX, pileBase - 12, 14, 12, '#0E141C');
    r(bagX + 4, pileBase - 14, 6, 2, '#0E141C');
    r(bagX + 2, pileBase - 11, 2, 5, '#1B2634');
    r(bagX + 9, pileBase - 9, 1, 1, '#8A6E22');
    // 左侧小纸箱
    r(18, floorY - 7, 14, 9, '#3A2A1B');
    r(18, floorY - 7, 14, 1, '#6E4A2C');
    r(24, floorY - 7, 2, 9, '#B07C4F');
    r(19, floorY - 5, 1, 1, '#0B0F14');

    // 地板
    const floorH = GH - floorY;
    r(0, floorY, GW, floorH, '#121821');
    for (let y = floorY + 3; y < GH; y += 8) {
      for (let x = ((y - floorY) / 8 % 2) * 6; x < GW; x += 12) {
        r(x, y, 6, 4, '#0E141B');
      }
    }
    // 地面危险线
    for (let x = 0; x < GW; x += 8) {
      r(x, floorY, 4, 2, '#6E5816');
      r(x + 4, floorY, 4, 2, '#0B0F14');
    }
    r(0, floorY + 2, GW, 1, '#0A0E13');
    // 地面像素电缆
    for (let x = 2; x < GW - 2; x += 1) {
      const cy = floorY + 6 + (Math.floor(x / 6) % 2);
      r(x, cy, 1, 1, x % 9 === 0 ? '#1F5A70' : '#1B2634');
    }
    // 底部暗角带
    r(0, GH - 2, GW, 2, '#070A0E');
  }

  function layout() {
    const floorH = Math.max(7, Math.min(16, Math.round(GH * 0.16)));
    floorY = GH - floorH;
    binK = Math.max(1, Math.min(3, Math.floor((floorY - 8) / 16)));
    binX = Math.round(GW * 0.5 - 8 * binK) - Math.round(GW * 0.03);
    lampX = Math.max(10, GW - 24);
    lampY = 2;
  }

  /* -------------------------------------------------------------- 状态控制 */
  function setState(next, ms = 600) {
    if (!['idle', 'charge', 'open', 'shock'].includes(next)) return;
    state = next;
    stateUntil = next === 'idle' ? 0 : now() + Math.max(0, ms);
    if (reduced) renderFrame(now(), true);
  }

  function spawnSparks(x, y, count, color, alt, power = 1) {
    const limit = reduced ? 0 : count;
    for (let i = 0; i < limit && sparks.length < MAX_PARTICLES; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = (10 + Math.random() * 26) * power;
      sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 14 * power,
        g: 46,
        life: 0.45 + Math.random() * 0.5,
        max: 0.9,
        c: Math.random() > 0.5 ? color : alt,
        s: Math.random() > 0.7 ? 2 : 1
      });
    }
  }

  function spawnBoxes(count, rarity) {
    const color = RARITY_COLOR[rarity] || RARITY_COLOR.N;
    const alt = RARITY_ALT[rarity] || '#E6F1D8';
    const limit = reduced ? Math.min(1, count) : Math.min(count, 8);
    for (let i = 0; i < limit && boxes.length < 40; i += 1) {
      boxes.push({
        x: binX + 8 * binK + (Math.random() - 0.5) * 4,
        y: floorY - 14 * binK + 2,
        vx: (Math.random() - 0.5) * 46,
        vy: -26 - Math.random() * 26,
        rot: 0,
        vr: (Math.random() - 0.5) * 10,
        life: 1.1 + Math.random() * 0.4,
        color,
        alt
      });
    }
  }

  function beam(rarity) {
    const color = RARITY_COLOR[rarity] || RARITY_COLOR.R;
    const alt = RARITY_ALT[rarity] || '#E6F1D8';
    if (!reduced) {
      const count = rarity === 'UR' ? 5 : rarity === 'SSR' ? 4 : rarity === 'SR' ? 3 : 2;
      for (let i = 0; i < count; i += 1) {
        const cx = Math.round(GW * (0.36 + i * (0.28 / Math.max(1, count - 1))));
        beams.push({
          x: cx,
          w: rarity === 'UR' ? 4 : 3,
          life: rarity === 'SSR' ? 1.0 : 0.75,
          max: rarity === 'SSR' ? 1.0 : 0.75,
          color: i % 2 === 0 ? color : alt,
          alt
        });
      }
    }
    if (rarity === 'SSR' || rarity === 'UR') {
      const n = reduced ? 0 : 26;
      for (let i = 0; i < n && confetti.length < MAX_PARTICLES; i += 1) {
        confetti.push({
          x: Math.random() * GW,
          y: -4 - Math.random() * 20,
          vy: 22 + Math.random() * 30,
          vx: (Math.random() - 0.5) * 12,
          life: 1.2 + Math.random() * 0.9,
          c: Math.random() > 0.4 ? color : (rarity === 'UR' ? '#00FFCC' : '#FFF3B0')
        });
      }
    }
  }

  function burst(rarity) {
    const color = RARITY_COLOR[rarity] || RARITY_COLOR.N;
    const alt = RARITY_ALT[rarity] || '#E6F1D8';
    spawnSparks(binX + 8 * binK, floorY - 12 * binK, rarity === 'UR' ? 22 : rarity === 'SSR' ? 18 : 10, color, alt, rarity === 'UR' ? 1.3 : 1);
  }

  function pop(count = 4, rarity = 'N') {
    spawnBoxes(count, rarity);
    spawnSparks(binX + 8 * binK, floorY - 14 * binK, rarity === 'N' ? 5 : 9, RARITY_COLOR[rarity] || RARITY_COLOR.N, RARITY_ALT[rarity] || '#E6F1D8', 0.8);
    setState(rarity === 'SR' ? 'shock' : 'open', rarity === 'SSR' || rarity === 'UR' ? 900 : 520);
  }

  function screenShake(ms = 300) {
    shakeUntil = now() + ms;
    if (state === 'idle') setState('shock', ms + 120);
  }

  /* ---------------------------------------------------------------- 渲染帧 */
  function renderLamp(ts) {
    let lit;
    if (state === 'shock') lit = Math.floor(ts / 60) % 2 === 0;
    else if (state === 'open' || state === 'charge') lit = Math.floor(ts / 120) % 2 === 0;
    else lit = Math.floor(ts / 700) % 4 !== 0;
    // 灯座
    px(lampX - 1, lampY - 1, 4, 5, '#0B0F14');
    px(lampX, lampY, 2, 3, lit ? '#FF3366' : '#3A1A22');
    if (lit) px(lampX, lampY, 1, 1, '#FFD0D8');
    // 光晕（像素阶梯）
    if (lit && state !== 'idle') {
      px(lampX - 2, lampY + 1, 1, 1, '#7A1E33');
      px(lampX + 3, lampY + 1, 1, 1, '#7A1E33');
    }
    // 支架
    px(lampX, lampY - 3, 1, 2, '#2A3646');
  }

  function renderZzz(ts) {
    if (reduced && ts) { /* 静态帧保留一枚 Z */ }
    const glyph = ['###', '..#', '.#.', '###'];
    for (let i = 0; i < 3; i += 1) {
      const cycle = ((time * 0.42 + i / 3) % 1 + 1) % 1;
      if (reduced && i > 0) continue;
      const prog = reduced ? 0.35 : cycle;
      const zx = binX + binK * (12 + prog * 7) + (i % 2) * 2;
      const zy = floorY - binK * 14 - prog * 16 + i * 1;
      const alpha = reduced ? 1 : Math.min(1, Math.sin(prog * Math.PI) * 1.4);
      if (alpha <= 0.15) continue;
      const color = i % 2 === 0 ? '#9BE564' : '#38BDF8';
      ctx.globalAlpha = alpha;
      for (let gy = 0; gy < 4; gy += 1) {
        for (let gx = 0; gx < 3; gx += 1) {
          if (glyph[gy][gx] === '#') px(Math.round(zx) + gx, Math.round(zy) + gy, 1, 1, color);
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  function renderBin(ts) {
    const pal = BIN_PALETTES[skin === 'gold' ? 'gold' : 'default'];
    // 呼吸晃动 1-2px
    let bob = 0;
    if (!reduced && state === 'idle') bob = (Math.floor(ts / 560) % 2 === 0) ? 0 : 1;
    // 抖动
    let jitterX = 0;
    let jitterY = 0;
    if (!reduced) {
      if (state === 'charge') {
        jitterX = (Math.floor(ts / 50) % 2 === 0) ? -1 : 1;
      } else if (state === 'shock') {
        jitterX = (Math.floor(ts / 40) % 2 === 0) ? -1 : 1;
        jitterY = (Math.floor(ts / 70) % 2 === 0) ? 0 : -1;
      } else if (idleEvent === 'shake' && ts < idleEventUntil) {
        jitterX = (Math.floor(ts / 60) % 2 === 0) ? -1 : 1;
      }
    }
    const bx = binX + jitterX;
    const by = floorY + 2 - 16 * binK + bob + jitterY;

    // 像素阴影
    px(binX - binK, floorY + 2, 16 * binK + binK * 2, 2, '#05070A');
    px(binX + 2, floorY + 4, 14 * binK, 1, '#05070A');

    // 眼睛
    let eyesOpen = state === 'open' || state === 'shock';
    if (!reduced && idleEvent === 'eyes' && ts < idleEventUntil) eyesOpen = true;
    if (state === 'charge') eyesOpen = true;
    const rows = eyesOpen ? openRows : closedRows;

    // 桶盖偏移
    let lidLift = 0;
    let lidShift = 0;
    if (state === 'open') {
      lidLift = 4 + (Math.floor(ts / 140) % 2);
      lidShift = Math.floor(ts / 180) % 2;
    } else if (state === 'charge') {
      lidLift = 1 + (Math.floor(ts / 55) % 2);
    } else if (state === 'shock') {
      lidLift = 2;
      lidShift = (Math.floor(ts / 80) % 2 === 0) ? -1 : 1;
    } else if (!reduced && idleEvent === 'lid' && ts < idleEventUntil) {
      lidLift = 1 + (Math.floor(ts / 90) % 2);
    }

    // UR 故障：左右色散残影
    if (state === 'shock' && !reduced) {
      drawRows(rows, bx - 1, by, binK, { ...pal, l: '#FF3366', d: '#3A0D1A', c: '#FF3366', t: '#FF3366' }, 7, 16, 0);
      drawRows(rows, bx + 1, by, binK, { ...pal, l: '#00FFCC', d: '#0A2B2B', c: '#00FFCC', t: '#00FFCC' }, 7, 16, 0);
    }

    // 桶身（7..15）
    drawRows(rows, bx, by, binK, pal, 7, 16, 0);
    // 桶盖（0..6）
    drawRows(rows, bx, by, binK, pal, 0, 7, lidShift);
    if (lidLift) {
      // 抬起后露出的桶口黑暗
      px(bx + 3 * binK, by + 7 * binK, 10 * binK, binK, '#05070A');
      px(bx + 4 * binK, by + 7 * binK, 8 * binK, 1, '#1B2634');
    }
  }

  function renderEffects(dt) {
    // 光柱
    for (let i = beams.length - 1; i >= 0; i -= 1) {
      const bm = beams[i];
      bm.life -= dt;
      if (bm.life <= 0) { beams.splice(i, 1); continue; }
      const prog = 1 - bm.life / bm.max;
      const top = Math.round((floorY - 16 * binK) * (1 - Math.min(1, prog * 1.6)));
      const flick = Math.floor(time * 24 + i) % 2 === 0;
      for (let y = top; y < floorY + 2; y += 4) {
        const wide = flick ? bm.w : Math.max(1, bm.w - 1);
        px(bm.x, y, wide, 2, bm.color);
        px(bm.x + bm.w, y + 2, 1, 1, bm.alt);
      }
      ctx.globalAlpha = 0.35;
      px(bm.x - 2, top, 1, floorY - top, bm.alt);
      px(bm.x + bm.w + 2, top, 1, floorY - top, bm.color);
      ctx.globalAlpha = 1;
    }
    // 火花
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const sp = sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) { sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += sp.g * dt;
      px(sp.x, sp.y, sp.s, sp.s, sp.c);
    }
    // 开出的像素卡片方块
    for (let i = boxes.length - 1; i >= 0; i -= 1) {
      const b = boxes[i];
      b.life -= dt;
      if (b.life <= 0) { boxes.splice(i, 1); continue; }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 54 * dt;
      b.rot += b.vr * dt;
      if (b.y > floorY + 4) { b.y = floorY + 4; b.vy *= -0.35; b.vx *= 0.6; }
      const s = 5;
      px(b.x, b.y, s, s, '#0B0F14');
      px(b.x + 1, b.y + 1, s - 2, s - 2, b.color);
      px(b.x + 1, b.y + 1, s - 2, 1, b.alt);
      px(b.x + 2, b.y + 2, 1, 1, '#0B0F14');
    }
    // 纸屑雨
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.life -= dt;
      if (c.life <= 0 || c.y > GH + 2) { confetti.splice(i, 1); continue; }
      c.y += c.vy * dt;
      c.x += c.vx * dt + Math.sin(time * 6 + i) * 0.4;
      px(c.x, c.y, 2, 2, c.c);
      px(c.x + 2, c.y + 1, 1, 1, c.c);
    }
  }

  function update(dt, ts) {
    if (state !== 'idle' && ts > stateUntil) {
      state = 'idle';
      stateUntil = 0;
    }
    if (state === 'idle' && ts > nextIdleAt) {
      const pool = ['eyes', 'shake', 'lid', 'eyes', 'lamp'];
      idleEvent = pool[Math.floor(Math.random() * pool.length)];
      const dur = idleEvent === 'eyes' ? 900 : idleEvent === 'shake' ? 380 : idleEvent === 'lid' ? 420 : 700;
      idleEventUntil = ts + dur;
      nextIdleAt = ts + dur + 1800 + Math.random() * 2400;
    }
    if (idleEvent && ts > idleEventUntil && state === 'idle') idleEvent = '';
  }

  function renderFrame(ts, still = false) {
    if (!W || !H || !bgCanvas) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0B0F14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bgCanvas, 0, 0);

    // 震屏（整数像素步进）
    let ox = 0;
    let oy = 0;
    if (!still && ts < shakeUntil) {
      ox = (Math.floor(ts / 40) % 2 === 0) ? -1 : 1;
      oy = (Math.floor(ts / 55) % 2 === 0) ? -1 : 1;
    }
    if (ox || oy) ctx.translate(ox, oy);

    renderLamp(ts);
    renderEffects(still ? 0 : lastDt);
    renderBin(ts);
    // 待机：闭眼打盹 + 像素 Zzz
    const sleeping = state === 'idle' && !(idleEvent === 'eyes' && ts < idleEventUntil);
    if (sleeping) renderZzz(ts);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  let lastDt = 0.016;
  function frame(ts) {
    if (!running || disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000 || 0.016));
    lastTs = ts;
    lastDt = dt;
    time += dt;
    update(dt, ts);
    renderFrame(ts, false);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (reduced || disposed) return;
    if (raf) cancelAnimationFrame(raf);
    running = true;
    lastTs = now();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width || canvas.clientWidth || 300));
    H = Math.max(1, Math.round(rect.height || canvas.clientHeight || 200));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    GH = Math.round(Math.max(56, Math.min(112, (160 * H) / W)));
    GW = Math.max(64, Math.round((GH * W) / H));
    S = Math.max(1, Math.round((W * dpr) / GW));
    const bw = GW * S;
    const bh = GH * S;
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    layout();
    paintBackground();
    renderFrame(now(), true);
    if (running && !reduced) start(); // 重启 rAF，防止卡在旧尺寸
  }

  const api = {
    resize,
    start,
    stop,
    pop,
    beam,
    burst,
    screenShake,
    setState,
    setReduced(v) {
      reduced = Boolean(v);
      if (reduced) { stop(); renderFrame(now(), true); } else if (!running) start();
    },
    setSkin(v) {
      skin = v === 'gold' ? 'gold' : 'default';
      renderFrame(now(), true);
    },
    dispose() {
      disposed = true;
      stop();
      sparks.length = 0;
      boxes.length = 0;
      beams.length = 0;
      confetti.length = 0;
      bgCanvas = null;
    },
    size() { return { w: W, h: H, gw: GW, gh: GH, scale: S }; }
  };
  Object.defineProperty(api, 'running', { get: () => running });

  return api;
}
