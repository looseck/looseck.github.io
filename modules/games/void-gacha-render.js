/**
 * 赛博垃圾桶 — Canvas 2D 舞台
 * 负责背景（离屏缓存）、垃圾桶本体与开盖、喷出的盒子、稀有度光柱与粒子。
 * 不做全屏逐像素处理；DPR 封顶 2；离开路由 / 页面隐藏时停止 rAF。
 */

const BASE_W = 520;
const BASE_H = 260;
const MAX_BOXES = 26;
const MAX_SPARKS = 160;

const RARITY_TINT = {
  N: '#8a9bb0',
  R: '#6fd6ff',
  SR: '#b08cff',
  SSR: '#ffd44d',
  UR: '#ff7bd5'
};

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

export function createStage(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  let reduced = options.reduced === true;
  let skin = options.skin === 'default' ? 'default' : options.skin;
  let running = false;
  let raf = 0;
  let last = 0;
  let dpr = 1;
  let width = BASE_W;
  let height = BASE_H;
  let time = 0;

  let lid = 0;
  let lidVelocity = 0;
  let lidHold = 0;
  let eyeBlink = 0;

  const boxes = [];
  const sparks = [];
  const beams = [];
  const specks = [];

  for (let i = 0; i < 24; i += 1) {
    specks.push({
      x: Math.random() * BASE_W,
      y: Math.random() * BASE_H,
      r: 0.6 + Math.random() * 1.6,
      speed: 0.6 + Math.random() * 1.8,
      drift: (Math.random() - 0.5) * 6
    });
  }

  let backdrop = null;

  function buildBackdrop() {
    const cache = document.createElement('canvas');
    cache.width = Math.max(1, Math.round(width * dpr));
    cache.height = Math.max(1, Math.round(height * dpr));
    const c = cache.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sky = c.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#07101a');
    sky.addColorStop(0.55, '#0a1520');
    sky.addColorStop(1, '#050a10');
    c.fillStyle = sky;
    c.fillRect(0, 0, width, height);

    // 远景霓虹轮廓
    c.strokeStyle = 'rgba(90, 190, 220, 0.16)';
    c.lineWidth = 1;
    const step = 34;
    for (let x = 0; x <= width; x += step) {
      c.beginPath();
      c.moveTo(x, height * 0.18);
      c.lineTo(x, height * 0.78);
      c.stroke();
    }
    for (let y = height * 0.2; y <= height * 0.78; y += step * 0.75) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(width, y);
      c.stroke();
    }

    // 地平线
    const groundY = height * 0.84;
    const ground = c.createLinearGradient(0, groundY - 6, 0, height);
    ground.addColorStop(0, 'rgba(184, 255, 92, 0.13)');
    ground.addColorStop(1, 'rgba(4, 8, 12, 0)');
    c.fillStyle = ground;
    c.fillRect(0, groundY - 6, width, height - groundY + 6);

    c.strokeStyle = 'rgba(184, 255, 92, 0.35)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(0, groundY);
    c.lineTo(width, groundY);
    c.stroke();

    // 地面蚀刻字
    if (width >= 430) {
      c.fillStyle = 'rgba(120, 160, 175, 0.22)';
      c.font = '600 10px "Segoe UI", system-ui, sans-serif';
      c.textAlign = 'right';
      c.fillText('VOID RECYCLE BAY  //  NO REFUND', width - 14, height - 10);
      c.textAlign = 'left';
    }

    backdrop = cache;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width || BASE_W));
    const h = Math.max(140, Math.round(rect.height || BASE_H));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = w;
    height = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildBackdrop();
    drawFrame(0);
  }

  function binMetrics() {
    const scale = Math.min(1.15, Math.max(0.62, width / 520));
    const bodyW = 96 * scale;
    const bodyH = 116 * scale;
    return {
      scale,
      x: width * 0.5,
      baseY: height * 0.84,
      bodyW,
      bodyH
    };
  }

  function drawBin(dt) {
    const m = binMetrics();
    const cx = m.x;
    const baseY = m.baseY;
    const w = m.bodyW;
    const h = m.bodyH;
    const gold = skin === 'gold';
    const stroke = gold ? '#ffd44d' : '#b8ff5c';

    // 光晕
    const glow = ctx.createRadialGradient(cx, baseY - h * 0.5, 4, cx, baseY - h * 0.5, w * 1.5);
    glow.addColorStop(0, gold ? 'rgba(255, 212, 77, 0.16)' : 'rgba(184, 255, 92, 0.14)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - w * 1.6, baseY - h * 1.6, w * 3.2, h * 2.2);

    // 桶身
    const topY = baseY - h;
    const topW = w;
    const bottomW = w * 0.84;
    ctx.beginPath();
    ctx.moveTo(cx - topW / 2, topY);
    ctx.lineTo(cx + topW / 2, topY);
    ctx.lineTo(cx + bottomW / 2, baseY - 4);
    ctx.quadraticCurveTo(cx, baseY + 6, cx - bottomW / 2, baseY - 4);
    ctx.closePath();
    const bodyGrad = ctx.createLinearGradient(cx - w / 2, topY, cx + w / 2, baseY);
    bodyGrad.addColorStop(0, 'rgba(18, 34, 28, 0.96)');
    bodyGrad.addColorStop(0.5, 'rgba(11, 22, 20, 0.98)');
    bodyGrad.addColorStop(1, 'rgba(8, 15, 14, 0.98)');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 竖向肋条
    ctx.strokeStyle = gold ? 'rgba(255, 212, 77, 0.35)' : 'rgba(184, 255, 92, 0.3)';
    ctx.lineWidth = 1;
    [-0.24, 0, 0.24].forEach((k) => {
      ctx.beginPath();
      ctx.moveTo(cx + topW * k * 0.9, topY + 10);
      ctx.lineTo(cx + bottomW * k * 0.9, baseY - 12);
      ctx.stroke();
    });

    // 警示条
    ctx.fillStyle = gold ? 'rgba(255, 212, 77, 0.16)' : 'rgba(184, 255, 92, 0.13)';
    ctx.fillRect(cx - w * 0.4, topY + h * 0.2, w * 0.8, 10 * m.scale);
    ctx.strokeStyle = gold ? 'rgba(255, 212, 77, 0.5)' : 'rgba(184, 255, 92, 0.45)';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.4, topY + h * 0.2);
    ctx.lineTo(cx + w * 0.4, topY + h * 0.2);
    ctx.moveTo(cx - w * 0.4, topY + h * 0.2 + 10 * m.scale);
    ctx.lineTo(cx + w * 0.4, topY + h * 0.2 + 10 * m.scale);
    ctx.stroke();

    // 眼睛（豆豆眼）
    const eyeY = topY + h * 0.5;
    const eyeR = 5.4 * m.scale;
    const blink = eyeBlink > 3240 ? Math.max(0.08, (3400 - eyeBlink) / 160) : 1;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(cx + side * w * 0.18, eyeY, eyeR, eyeR * Math.max(0.15, blink), 0, 0, Math.PI * 2);
      ctx.fillStyle = stroke;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    // 嘴
    ctx.beginPath();
    ctx.strokeStyle = gold ? 'rgba(255, 212, 77, 0.8)' : 'rgba(184, 255, 92, 0.75)';
    ctx.lineWidth = 2;
    const mouthY = topY + h * 0.66;
    ctx.moveTo(cx - w * 0.12, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + 6 * m.scale, cx + w * 0.12, mouthY);
    ctx.stroke();

    // 盖子
    const lidH = 18 * m.scale;
    ctx.save();
    const pivotX = cx + topW / 2 + 2;
    const pivotY = topY - 2;
    ctx.translate(pivotX, pivotY);
    ctx.rotate(-lid * 1.05);
    ctx.translate(-pivotX, -pivotY);
    ctx.beginPath();
    const lx = cx - topW / 2 - 6;
    const lw = topW + 12;
    ctx.moveTo(lx, topY - 2);
    ctx.lineTo(lx + lw, topY - 2);
    ctx.lineTo(lx + lw - 8, topY - lidH);
    ctx.lineTo(lx + 8, topY - lidH);
    ctx.closePath();
    ctx.fillStyle = gold ? 'rgba(48, 38, 12, 0.98)' : 'rgba(16, 30, 24, 0.98)';
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 盖把手
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(cx - 12, topY - lidH - 9, 24, 8, 4) : ctx.rect(cx - 12, topY - lidH - 9, 24, 8);
    ctx.fillStyle = stroke;
    ctx.globalAlpha = 0.75;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawFrame(dt) {
    if (!backdrop) buildBackdrop();
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backdrop, 0, 0, width, height);

    // 空中漂浮尘埃
    specks.forEach((s) => {
      const y = (s.y + time * s.speed) % height;
      const x = (s.x + Math.sin(time * 0.4 + s.y) * s.drift) % width;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(184, 255, 92, 0.2)';
      ctx.fill();
    });

    // 光柱（在桶后面）
    beams.forEach((b) => {
      const alpha = Math.max(0, b.life / b.maxLife);
      const grad = ctx.createLinearGradient(b.x, height * 0.84, b.x, height * 0.84 - b.height);
      grad.addColorStop(0, hexToRgba(b.color, 0.42 * alpha));
      grad.addColorStop(0.6, hexToRgba(b.color, 0.18 * alpha));
      grad.addColorStop(1, hexToRgba(b.color, 0));
      ctx.fillStyle = grad;
      const wTop = b.width * 0.42;
      const wBottom = b.width;
      ctx.beginPath();
      ctx.moveTo(b.x - wBottom / 2, height * 0.84);
      ctx.lineTo(b.x + wBottom / 2, height * 0.84);
      ctx.lineTo(b.x + wTop / 2, height * 0.84 - b.height);
      ctx.lineTo(b.x - wTop / 2, height * 0.84 - b.height);
      ctx.closePath();
      ctx.fill();
    });

    drawBin(dt);

    // 盒子
    boxes.forEach((b) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      const size = b.size;
      ctx.fillStyle = hexToRgba(RARITY_TINT[b.rarity] || '#8a9bb0', b.rarity === 'N' || b.rarity === 'R' ? 0.16 : 0.28);
      ctx.strokeStyle = RARITY_TINT[b.rarity] || '#8a9bb0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.rect(-size / 2, -size / 2, size, size);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-size / 2, -size / 6);
      ctx.lineTo(size / 2, -size / 6);
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(-size / 6, -size / 6);
      ctx.lineTo(-size / 6, size / 2);
      ctx.stroke();
      ctx.restore();
    });

    // 粒子
    sparks.forEach((p) => {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    ctx.globalAlpha = 1;

    if (dt > 0) update(dt);
  }

  function update(dt) {
    const step = Math.min(dt, 48) / 16.67;
    time += step * 0.016;

    // 盖子弹簧
    if (lidHold > 0) {
      lidHold -= dt;
      lid = lerp(lid, 1, 0.35 * step);
    } else {
      lidVelocity += (0 - lid) * 0.28 * step;
      lidVelocity *= 0.82;
      lid += lidVelocity;
      if (Math.abs(lidVelocity) < 0.0015 && Math.abs(lid) < 0.002) { lid = 0; lidVelocity = 0; }
    }

    // 每 3.4s 眨一次：只有最后 160ms 闭眼，其余时间保持睁眼
    eyeBlink = (eyeBlink + dt) % 3400;

    for (let i = boxes.length - 1; i >= 0; i -= 1) {
      const b = boxes[i];
      b.x += b.vx * step;
      b.y += b.vy * step;
      b.vy += 0.24 * step;
      b.rot += b.vr * step;
      b.life -= dt;
      if (b.y > height * 0.9 || b.life <= 0) boxes.splice(i, 1);
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const p = sparks[i];
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += 0.12 * step;
      p.life -= dt;
      if (p.life <= 0 || p.y > height) sparks.splice(i, 1);
    }

    for (let i = beams.length - 1; i >= 0; i -= 1) {
      const b = beams[i];
      b.life -= dt;
      if (b.life <= 0) beams.splice(i, 1);
    }
  }

  function loop(ts) {
    if (!running) return;
    const dt = last ? ts - last : 16;
    last = ts;
    drawFrame(dt);
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  /** 抽卡时：开盖 + 喷盒子 */
  function pop(count = 1, rarity = 'N') {
    lidHold = reduced ? 90 : 520;
    lidVelocity = 0.06;
    if (reduced) { drawFrame(0); return; }
    const m = binMetrics();
    for (let i = 0; i < count && boxes.length < MAX_BOXES; i += 1) {
      const tint = rarity === 'N' && i > 0 ? 'N' : rarity;
      boxes.push({
        x: m.x + (Math.random() - 0.5) * m.bodyW * 0.4,
        y: m.baseY - m.bodyH * 0.98,
        vx: (Math.random() - 0.5) * 3.4,
        vy: -(2.6 + Math.random() * 2.4),
        rot: Math.random() * 0.6 - 0.3,
        vr: (Math.random() - 0.5) * 0.16,
        size: 13 + Math.random() * 5,
        life: 1500,
        rarity: tint
      });
    }
    start();
  }

  /** 稀有度光柱 */
  function beam(rarity) {
    if (rarity !== 'SSR' && rarity !== 'UR') return;
    const m = binMetrics();
    beams.push({
      x: m.x,
      width: rarity === 'UR' ? m.bodyW * 2.6 : m.bodyW * 1.7,
      height: rarity === 'UR' ? height * 0.92 : height * 0.66,
      life: rarity === 'UR' ? 1400 : 900,
      maxLife: rarity === 'UR' ? 1400 : 900,
      color: RARITY_TINT[rarity]
    });
    burst(rarity);
    start();
  }

  function burst(rarity) {
    const m = binMetrics();
    const color = RARITY_TINT[rarity] || '#b8ff5c';
    const count = reduced ? 0 : rarity === 'UR' ? 46 : 30;
    for (let i = 0; i < count && sparks.length < MAX_SPARKS; i += 1) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const speed = 2.4 + Math.random() * 5;
      sparks.push({
        x: m.x + (Math.random() - 0.5) * m.bodyW * 0.5,
        y: m.baseY - m.bodyH,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 3,
        color,
        life: 700 + Math.random() * 700,
        maxLife: 1400
      });
    }
  }

  function screenShake(duration = 260) {
    if (reduced) return;
    const root = canvas.parentElement;
    if (!root) return;
    root.classList.remove('is-shaking');
    void root.offsetWidth;
    root.classList.add('is-shaking');
    window.setTimeout(() => root.classList.remove('is-shaking'), duration);
  }

  function setReduced(value) {
    reduced = value === true;
    if (reduced) stop();
    else start();
    drawFrame(0);
  }

  function setSkin(value) {
    skin = value === 'gold' ? 'gold' : 'default';
    drawFrame(0);
  }

  function dispose() {
    stop();
    boxes.length = 0;
    sparks.length = 0;
    beams.length = 0;
    backdrop = null;
  }

  return {
    resize,
    start,
    stop,
    pop,
    beam,
    burst,
    screenShake,
    setReduced,
    setSkin,
    dispose,
    get running() { return running; },
    get size() { return { width, height, dpr }; }
  };
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#ffffff').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16) || 0xffffff;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
