/* ==========================================================================
   CAT_COMMAND.EXE — 猫令如山 · Canvas 2D 渲染
   软糖 Q 版 + 粗描边贴纸风：奶油暖色夜晚厨房、大头圆身短腿橘猫「大橘」、
   豆子团子大小老鼠。静态场景缓存到离屏 Canvas，动态角色走分件姿态绘制。
   ========================================================================== */

const TAU = Math.PI * 2;
const OUTLINE = '#553424';
const OUTLINE_SOFT = '#6b4331';
const FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

export const PROP_LAYOUT = Object.freeze({
  hole: { x: 0.105, y: 0.845, kind: 'hole', label: '老鼠洞', r: 0.13 },
  bowl: { x: 0.445, y: 0.825, kind: 'food', label: '食盆', r: 0.10, noise: 0.19, tension: 34, sound: 'patBowl', descriptor: '哐当' },
  toy: { x: 0.825, y: 0.825, kind: 'toy', label: '铃铛球', r: 0.095, noise: 0.22, tension: 40, sound: 'patToy', descriptor: '叮铃' },
  cheese: { x: 0.735, y: 0.455, kind: 'food', label: '奶酪盘', r: 0.115, noise: 0.17, tension: 30, sound: 'patCup', descriptor: '叮' },
  cup: { x: 0.615, y: 0.445, kind: 'prop', label: '马克杯', r: 0.095, noise: 0.19, tension: 36, sound: 'patCup', descriptor: '当啷' },
  box: { x: 0.895, y: 0.665, kind: 'prop', label: '纸箱', r: 0.115, noise: 0.23, tension: 42, sound: 'patBox', descriptor: '咚' }
});

export const PATTABLE_IDS = Object.freeze(['bowl', 'toy', 'cheese', 'cup', 'box']);

function roundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function oval(ctx, cx, cy, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU);
}

function paint(ctx, fill, stroke = OUTLINE, lw = 3) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/* --------------------------------------------------------------------------
   Static background (cached)
   -------------------------------------------------------------------------- */

export function createRenderer({ canvas }) {
  const ctx = canvas.getContext('2d');
  let W = 1;
  let H = 1;
  let dpr = 1;
  let minDim = 1;
  let bgCanvas = null;
  let bgCtx = null;

  function resize(width, height, pixelRatio = 1) {
    W = Math.max(1, width);
    H = Math.max(1, height);
    dpr = clamp(pixelRatio || 1, 1, 2);
    minDim = Math.min(W, H);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    bgCtx = bgCanvas.getContext('2d');
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBackground(bgCtx, W, H, minDim);
  }

  function paintBackground(c, w, h, m) {
    const lw = Math.max(2.4, m * 0.008);
    /* wall */
    const wall = c.createLinearGradient(0, 0, 0, h * 0.6);
    wall.addColorStop(0, '#ffe7bf');
    wall.addColorStop(0.55, '#ffd9a4');
    wall.addColorStop(1, '#f7c48b');
    c.fillStyle = wall;
    c.fillRect(0, 0, w, h);

    /* wallpaper: soft cream polka dots + scalloped lower band */
    c.save();
    c.globalAlpha = 0.28;
    c.fillStyle = '#fff3dc';
    const step = Math.max(36, m * 0.14);
    for (let y = step * 0.45; y < h * 0.54; y += step) {
      for (let x = ((Math.round(y / step) % 2) ? step * 0.9 : step * 0.45); x < w; x += step) {
        oval(c, x, y, step * 0.075, step * 0.075);
        c.fill();
      }
    }
    c.restore();
    c.save();
    c.fillStyle = '#f6b97e';
    c.globalAlpha = 0.42;
    c.fillRect(0, h * 0.505, w, h * 0.045);
    c.restore();

    /* floor */
    const floorY = h * 0.55;
    const floor = c.createLinearGradient(0, floorY, 0, h);
    floor.addColorStop(0, '#efb171');
    floor.addColorStop(0.55, '#e29a5e');
    floor.addColorStop(1, '#d88b50');
    c.fillStyle = floor;
    c.fillRect(0, floorY, w, h - floorY);
    /* baseboard */
    c.save();
    roundedRect(c, -6, floorY - m * 0.022, w + 12, m * 0.048, m * 0.012);
    paint(c, '#ffe5c0', OUTLINE, lw);
    c.restore();
    c.strokeStyle = 'rgba(150, 88, 48, 0.26)';
    c.lineWidth = Math.max(1.5, m * 0.005);
    const plankGap = Math.max(42, m * 0.14);
    for (let i = 1; i < 5; i += 1) {
      const y = floorY + (h - floorY) * (i / 5) + Math.sin(i * 2.4) * 4;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + 5, w * 0.68, y - 5, w, y + 2);
      c.stroke();
    }
    for (let i = 0; i < 7; i += 1) {
      const x = (i + 0.5) * w / 7 + (i % 2 ? 18 : -14);
      const y0 = floorY + ((i % 3) + 0.4) * (h - floorY) / 3.4;
      c.beginPath();
      c.moveTo(x, y0);
      c.lineTo(x + 4, y0 + plankGap * 0.55);
      c.stroke();
    }

    /* cozy rug */
    c.save();
    const rugX = w * 0.44;
    const rugY = h * 0.75;
    oval(c, rugX, rugY, w * 0.33, h * 0.13);
    paint(c, '#ffe9cb', OUTLINE, lw);
    oval(c, rugX, rugY, w * 0.285, h * 0.105);
    paint(c, '#f7c9a3', '#e7a579', lw * 0.6);
    oval(c, rugX, rugY, w * 0.19, h * 0.066);
    paint(c, '#ffe2bf', null);
    c.restore();

    /* window with night sky */
    const winW = Math.min(w * 0.31, m * 0.62);
    const winH = Math.min(h * 0.29, m * 0.52);
    const winX = w * 0.5 - winW / 2;
    const winY = h * 0.075;
    c.save();
    /* frame */
    roundedRect(c, winX - m * 0.028, winY - m * 0.028, winW + m * 0.056, winH + m * 0.056, m * 0.07);
    paint(c, '#f5d3a7', OUTLINE, lw);
    roundedRect(c, winX - m * 0.012, winY - m * 0.012, winW + m * 0.024, winH + m * 0.024, m * 0.045);
    const sky = c.createLinearGradient(0, winY, 0, winY + winH);
    sky.addColorStop(0, '#263261');
    sky.addColorStop(0.58, '#4d4b8f');
    sky.addColorStop(1, '#8a68b7');
    c.fillStyle = sky;
    c.fill();
    /* stars */
    c.fillStyle = '#fff1b8';
    const stars = [[0.16, 0.18, 1.6], [0.32, 0.34, 1.1], [0.78, 0.2, 1.5], [0.86, 0.46, 1.0], [0.22, 0.55, 1.0], [0.58, 0.42, 1.2]];
    stars.forEach(([sx, sy, r], i) => {
      c.beginPath();
      c.arc(winX + winW * sx, winY + winH * sy, Math.max(1.2, m * 0.006 * r), 0, TAU);
      c.fill();
      if (i % 2 === 0) {
        c.strokeStyle = 'rgba(255, 241, 184, 0.65)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(winX + winW * sx - 4, winY + winH * sy);
        c.lineTo(winX + winW * sx + 4, winY + winH * sy);
        c.stroke();
      }
    });
    /* moon */
    const moonX = winX + winW * 0.68;
    const moonY = winY + winH * 0.27;
    const moonR = Math.min(winW, winH) * 0.135;
    oval(c, moonX, moonY, moonR * 1.45, moonR * 1.45);
    c.fillStyle = 'rgba(255, 238, 170, 0.2)';
    c.fill();
    oval(c, moonX, moonY, moonR, moonR);
    paint(c, '#ffedb0', '#e8be6e', Math.max(1.6, lw * 0.55));
    c.fillStyle = 'rgba(232, 190, 110, 0.55)';
    [[-0.35, -0.1, 0.2], [0.28, 0.22, 0.15], [-0.05, 0.42, 0.11]].forEach(([dx, dy, r]) => {
      oval(c, moonX + moonR * dx, moonY + moonR * dy, moonR * r, moonR * r);
      c.fill();
    });
    /* clouds */
    c.fillStyle = 'rgba(191, 173, 236, 0.5)';
    oval(c, winX + winW * 0.24, winY + winH * 0.8, winW * 0.16, winH * 0.06);
    c.fill();
    oval(c, winX + winW * 0.7, winY + winH * 0.83, winW * 0.22, winH * 0.07);
    c.fill();
    /* window mullions */
    c.strokeStyle = OUTLINE;
    c.lineWidth = lw * 0.9;
    c.beginPath();
    c.moveTo(winX + winW / 2, winY);
    c.lineTo(winX + winW / 2, winY + winH);
    c.moveTo(winX, winY + winH * 0.46);
    c.lineTo(winX + winW, winY + winH * 0.46);
    c.stroke();
    roundedRect(c, winX - m * 0.012, winY - m * 0.012, winW + m * 0.024, winH + m * 0.024, m * 0.045);
    paint(c, null, OUTLINE, lw);
    /* sill */
    roundedRect(c, winX - m * 0.06, winY + winH + m * 0.012, winW + m * 0.12, m * 0.05, m * 0.02);
    paint(c, '#ffe8c4', OUTLINE, lw);
    c.restore();
    /* curtains */
    const curtainColor = '#bfe6d1';
    c.save();
    c.fillStyle = curtainColor;
    c.strokeStyle = OUTLINE;
    c.lineWidth = lw * 0.85;
    c.lineJoin = 'round';
    const cw = winW * 0.2;
    /* left curtain */
    c.beginPath();
    c.moveTo(winX - m * 0.03, winY - m * 0.045);
    c.quadraticCurveTo(winX + cw * 0.7, winY - m * 0.02, winX + cw * 0.55, winY + winH * 0.48);
    c.quadraticCurveTo(winX + cw * 0.42, winY + winH * 0.66, winX + cw * 0.85, winY + winH + m * 0.03);
    c.lineTo(winX - m * 0.045, winY + winH + m * 0.03);
    c.closePath();
    c.fill();
    c.stroke();
    /* right curtain */
    c.beginPath();
    c.moveTo(winX + winW + m * 0.03, winY - m * 0.045);
    c.quadraticCurveTo(winX + winW - cw * 0.7, winY - m * 0.02, winX + winW - cw * 0.55, winY + winH * 0.48);
    c.quadraticCurveTo(winX + winW - cw * 0.42, winY + winH * 0.66, winX + winW - cw * 0.85, winY + winH + m * 0.03);
    c.lineTo(winX + winW + m * 0.045, winY + winH + m * 0.03);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#f39b7c';
    oval(c, winX + cw * 0.42, winY + winH * 0.5, cw * 0.34, m * 0.018);
    c.fill();
    oval(c, winX + winW - cw * 0.42, winY + winH * 0.5, cw * 0.34, m * 0.018);
    c.fill();
    c.restore();

    /* shelf on the left wall */
    c.save();
    const shelfY = h * 0.34;
    const shelfX = Math.max(m * 0.05, w * 0.035);
    const shelfW = Math.min(w * 0.27, m * 0.48);
    roundedRect(c, shelfX, shelfY, shelfW, m * 0.038, m * 0.012);
    paint(c, '#e7b277', OUTLINE, lw);
    /* jars + plant */
    const jarData = [[0.16, 0.075, '#f5a6a0'], [0.36, 0.1, '#ffd171'], [0.56, 0.085, '#9fd8cf']];
    jarData.forEach(([fx, fw, color]) => {
      const jx = shelfX + shelfW * fx;
      const jw = shelfW * fw;
      const jh = m * 0.11;
      roundedRect(c, jx, shelfY - jh, jw, jh, m * 0.02);
      paint(c, color, OUTLINE, lw * 0.8);
      roundedRect(c, jx + jw * 0.18, shelfY - jh - m * 0.02, jw * 0.64, m * 0.026, m * 0.008);
      paint(c, '#fff1d6', OUTLINE, lw * 0.7);
    });
    const potX = shelfX + shelfW * 0.82;
    const potY = shelfY - m * 0.075;
    c.fillStyle = '#7dbb8d';
    c.strokeStyle = OUTLINE;
    c.lineWidth = lw * 0.75;
    [[-0.05, -0.055], [0.01, -0.08], [0.06, -0.05]].forEach(([dx, dy], i) => {
      c.save();
      c.translate(potX + m * dx, potY + m * dy * 0.5);
      c.rotate((i - 1) * 0.55);
      oval(c, 0, -m * 0.03, m * 0.026, m * 0.058);
      c.fill();
      c.stroke();
      c.restore();
    });
    roundedRect(c, potX - m * 0.045, potY, m * 0.09, m * 0.075, m * 0.018);
    paint(c, '#f2a17e', OUTLINE, lw * 0.8);
    c.restore();

    /* lamp */
    c.save();
    const lampX = w * 0.67;
    const lampY = h * 0.075;
    c.strokeStyle = OUTLINE;
    c.lineWidth = Math.max(2, lw * 0.65);
    c.beginPath();
    c.moveTo(lampX, 0);
    c.lineTo(lampX, lampY - m * 0.08);
    c.stroke();
    /* warm glow */
    const glow = c.createRadialGradient(lampX, lampY + m * 0.03, m * 0.02, lampX, lampY + m * 0.05, m * 0.42);
    glow.addColorStop(0, 'rgba(255, 224, 130, 0.45)');
    glow.addColorStop(1, 'rgba(255, 224, 130, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(lampX, lampY + m * 0.04, m * 0.42, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(lampX - m * 0.105, lampY + m * 0.02);
    c.quadraticCurveTo(lampX - m * 0.08, lampY - m * 0.11, lampX, lampY - m * 0.12);
    c.quadraticCurveTo(lampX + m * 0.08, lampY - m * 0.11, lampX + m * 0.105, lampY + m * 0.02);
    c.closePath();
    paint(c, '#ffd36e', OUTLINE, lw);
    oval(c, lampX, lampY + m * 0.02, m * 0.105, m * 0.022);
    paint(c, '#ffeaa8', OUTLINE, lw * 0.8);
    c.restore();

    /* low table on the right */
    c.save();
    const tableX = w * 0.535;
    const tableW = w * 0.36;
    const tableTop = h * 0.395;
    const tableH = h * 0.095;
    /* legs */
    roundedRect(c, tableX + tableW * 0.08, tableTop + tableH * 0.7, tableW * 0.075, h * 0.105, m * 0.018);
    paint(c, '#cf8a52', OUTLINE, lw);
    roundedRect(c, tableX + tableW * 0.84, tableTop + tableH * 0.7, tableW * 0.075, h * 0.105, m * 0.018);
    paint(c, '#cf8a52', OUTLINE, lw);
    /* top */
    roundedRect(c, tableX, tableTop, tableW, tableH, m * 0.036);
    const wood = c.createLinearGradient(0, tableTop, 0, tableTop + tableH);
    wood.addColorStop(0, '#f3bd7f');
    wood.addColorStop(1, '#d9965e');
    paint(c, wood, OUTLINE, lw);
    /* wood grain */
    c.strokeStyle = 'rgba(130, 78, 43, 0.3)';
    c.lineWidth = Math.max(1.4, lw * 0.45);
    [0.32, 0.6].forEach((f) => {
      c.beginPath();
      c.moveTo(tableX + tableW * 0.08, tableTop + tableH * f);
      c.bezierCurveTo(tableX + tableW * 0.35, tableTop + tableH * (f + 0.08), tableX + tableW * 0.68, tableTop + tableH * (f - 0.08), tableX + tableW * 0.92, tableTop + tableH * f);
      c.stroke();
    });
    /* checkered runner */
    const clothX = tableX + tableW * 0.04;
    const clothY = tableTop + tableH * 0.94;
    const clothW = tableW * 0.3;
    const clothH = h * 0.075;
    c.save();
    c.beginPath();
    c.rect(clothX, clothY, clothW, clothH);
    c.clip();
    c.fillStyle = '#fff0d8';
    c.fillRect(clothX, clothY, clothW, clothH);
    c.fillStyle = '#f2a68f';
    const cell = m * 0.038;
    for (let yy = 0; yy < 3; yy += 1) {
      for (let xx = 0; xx < 6; xx += 1) {
        if ((xx + yy) % 2 === 0) c.fillRect(clothX + xx * cell, clothY + yy * cell, cell, cell);
      }
    }
    c.restore();
    roundedRect(c, clothX, clothY, clothW, clothH, m * 0.012);
    paint(c, null, OUTLINE, lw * 0.75);
    c.restore();

    /* mouse hole bottom-left */
    c.save();
    const holeX = PROP_LAYOUT.hole.x * w;
    const holeY = PROP_LAYOUT.hole.y * h;
    const holeR = PROP_LAYOUT.hole.r * m * 0.9;
    oval(c, holeX, holeY, holeR * 1.28, holeR * 0.92);
    paint(c, '#e9b079', OUTLINE, lw);
    c.beginPath();
    c.moveTo(holeX - holeR * 0.82, holeY + holeR * 0.5);
    c.lineTo(holeX - holeR * 0.82, holeY - holeR * 0.05);
    c.bezierCurveTo(holeX - holeR * 0.82, holeY - holeR * 0.92, holeX + holeR * 0.82, holeY - holeR * 0.92, holeX + holeR * 0.82, holeY - holeR * 0.05);
    c.lineTo(holeX + holeR * 0.82, holeY + holeR * 0.5);
    c.closePath();
    paint(c, '#3a241d', OUTLINE, lw);
    /* tiny welcome mat */
    oval(c, holeX + holeR * 1.35, holeY + holeR * 0.52, holeR * 0.55, holeR * 0.2);
    paint(c, '#f7d6ae', OUTLINE, lw * 0.7);
    c.restore();

    /* corner plant / details */
    c.save();
    c.fillStyle = 'rgba(255, 255, 255, 0.22)';
    oval(c, w * 0.93, h * 0.12, m * 0.1, m * 0.065);
    c.fill();
    c.restore();
  }

  /* ------------------------------------------------------------------------
     Cat pose
     ------------------------------------------------------------------------ */
  function catTargetPose(cat) {
    const base = {
      crouch: 0.2,
      headTilt: 0,
      headY: 0,
      eyeOpen: 0.92,
      pupil: 0.72,
      earBack: 0,
      earPerk: 0.25,
      mouth: 'smile',
      mouthOpen: 0,
      bodyStretch: 1,
      bodySquash: 1,
      pawFront: 0,
      pawBack: 0,
      tailLift: 0.8,
      tailSpeed: 1,
      joy: 0,
      tremble: 0,
      headTurn: 0
    };
    const set = (overrides) => ({ ...base, ...overrides });
    switch (cat.action) {
      case 'stalk':
        return set({ crouch: 0.72, headY: 0.1, eyeOpen: 0.98, pupil: 0.55, earPerk: 0.55, mouth: 'focus', bodyStretch: 1.07, tailLift: 0.52, tailSpeed: 1.8, headY2: 0 });
      case 'pounce':
        return set({ crouch: 0.12, eyeOpen: 1, pupil: 0.48, earPerk: 0.65, mouth: 'grit', bodyStretch: 1.26, bodySquash: 0.86, pawFront: 1, pawBack: 1, tailLift: 1.15, tailSpeed: 2.6 });
      case 'ambush':
        return set({ crouch: 0.86, eyeOpen: 0.9, pupil: 0.52, earPerk: 0.45, mouth: 'focus', bodyStretch: 1.09, bodySquash: 0.9, tailLift: 0.35, tailSpeed: 0.45 });
      case 'hiss':
        return set({ crouch: 0.36, headY: -0.06, eyeOpen: 0.54, pupil: 0.32, earBack: 1, earPerk: 0, mouth: 'hiss', mouthOpen: 1, bodyStretch: 0.96, pawFront: 0.55, tailLift: 1.28, tailSpeed: 3.4, tremble: 0.25 });
      case 'resist':
        return set({ crouch: 0.4, headTilt: -0.22, eyeOpen: 0.52, pupil: 0.42, earBack: 0.9, earPerk: 0, mouth: 'grit', bodyStretch: 0.98, pawFront: 0.45, tailLift: 0.5, tailSpeed: 2.6, tremble: 0.4 });
      case 'fear':
        return set({ crouch: 0.88, headY: 0.08, headTilt: 0.12, eyeOpen: 1.18, pupil: 0.35, earBack: 1, earPerk: 0, mouth: 'wobble', bodySquash: 0.9, tailLift: 0.22, tailSpeed: 3.2, tremble: 0.55 });
      case 'play':
        return set({ crouch: 0.32, headY: -0.03, eyeOpen: 0.3, pupil: 0.8, earPerk: 0.65, mouth: 'openSmile', mouthOpen: 0.7, bodyStretch: 1.05, pawFront: 0.72, tailLift: 1.2, tailSpeed: 3.2, joy: 1 });
      case 'sniff':
        return set({ crouch: 0.48, headY: 0.14, eyeOpen: 0.62, pupil: 0.72, earPerk: 0.55, mouth: 'oh', bodyStretch: 1.06, tailLift: 0.65, tailSpeed: 1.1 });
      case 'eat':
        return set({ crouch: 0.62, headY: 0.25, eyeOpen: 0.28, pupil: 0.85, earPerk: 0.4, mouth: 'openSmile', mouthOpen: 0.55, bodyStretch: 1.03, tailLift: 1.1, tailSpeed: 2, joy: 1 });
      case 'success':
        return set({ crouch: 0.15, headY: -0.04, eyeOpen: 0.26, pupil: 0.85, earPerk: 0.7, mouth: 'openSmile', mouthOpen: 0.85, bodyStretch: 1.04, pawFront: 0.35, tailLift: 1.3, tailSpeed: 3.6, joy: 1 });
      case 'fail':
        return set({ crouch: 0.74, headY: 0.16, eyeOpen: 0.2, pupil: 0.8, earBack: 0.78, earPerk: 0, mouth: 'wobble', bodySquash: 0.94, tailLift: 0.18, tailSpeed: 0.5 });
      case 'carry':
        return set({ crouch: 0.26, headY: 0.02, eyeOpen: cat.struggle ? 0.58 : 0.8, pupil: cat.struggle ? 0.4 : 0.8, earBack: cat.struggle ? 0.75 : 0.1, earPerk: cat.struggle ? 0 : 0.4, mouth: cat.struggle ? 'grit' : 'oh', bodyStretch: 0.96, bodySquash: 0.92, pawFront: 0.9, pawBack: 0.8, tailLift: 0.2, tailSpeed: cat.struggle ? 3.4 : 1.4, tremble: cat.struggle ? 0.5 : 0.05, joy: cat.struggle ? 0 : 0.6 });
      case 'alert':
        return set({ crouch: 0.22, headY: -0.08, eyeOpen: 1, pupil: 0.46, earPerk: 0.9, mouth: 'oh', tailLift: 1.15, tailSpeed: 1.6 });
      default:
        return set({ crouch: 0.2, eyeOpen: 0.9, pupil: 0.72, earPerk: 0.25, mouth: 'smile', tailLift: 0.78, tailSpeed: 0.85 });
    }
  }

  function updatePose(cat, dt) {
    if (!cat.pose) {
      cat.pose = catTargetPose(cat);
    }
    const target = catTargetPose(cat);
    const rate = 1 - Math.exp(-dt * (cat.poseRate || 13));
    Object.keys(target).forEach((key) => {
      if (key === 'mouth') {
        if (cat.pose.mouth !== target.mouth) {
          // Snap mouth to the new expression; face parts are short and need to read immediately.
          cat.pose.mouth = target.mouth;
        }
      } else if (typeof target[key] === 'number') {
        cat.pose[key] += (target[key] - cat.pose[key]) * rate;
      }
    });
    return cat.pose;
  }

  /* ------------------------------------------------------------------------
     Dynamic props
     ------------------------------------------------------------------------ */
  function drawProp(c, id, prop, model) {
    const layout = PROP_LAYOUT[id];
    if (!layout || id === 'hole') return;
    const m = model.minDim;
    const lw = Math.max(2.8, m * 0.0092);
    const cx = layout.x * model.W;
    const cy = layout.y * model.H;
    const wobble = prop?.wobble || 0;
    const rot = Math.sin(wobble * Math.PI * 5) * 0.1 * wobble;
    const scale = 1 + Math.sin(wobble * Math.PI * 7) * 0.045 * wobble;
    /* 地面可互动物品统一放大，保证在猫和提示条旁边一眼能看见 */
    const boost = id === 'bowl' || id === 'toy' ? 1.24 : id === 'box' ? 1.2 : 1;
    c.save();
    c.translate(cx, cy);
    c.rotate(rot);
    c.scale(scale * boost, (2 - scale) * boost);
    /* contact shadow */
    c.fillStyle = 'rgba(102, 58, 33, 0.18)';
    oval(c, 0, m * 0.014, m * 0.078, m * 0.022);
    c.fill();

    if (id === 'cheese') {
      /* plate */
      oval(c, 0, m * 0.004, m * 0.082, m * 0.028);
      paint(c, '#fff3df', OUTLINE, lw);
      oval(c, 0, m * 0.001, m * 0.061, m * 0.02);
      paint(c, '#bfe4e0', '#6f9fa1', lw * 0.55);
      /* cheese wedge */
      c.beginPath();
      c.moveTo(-m * 0.046, -m * 0.004);
      c.lineTo(-m * 0.008, -m * 0.095);
      c.quadraticCurveTo(m * 0.006, -m * 0.104, m * 0.022, -m * 0.092);
      c.lineTo(m * 0.058, -m * 0.012);
      c.quadraticCurveTo(m * 0.01, m * 0.016, -m * 0.046, -m * 0.004);
      c.closePath();
      paint(c, '#ffd35f', OUTLINE, lw);
      c.fillStyle = '#f0ae3e';
      [[-0.01, -0.042, 0.013], [0.026, -0.03, 0.011], [0.006, -0.014, 0.009], [-0.026, -0.018, 0.008]].forEach(([dx, dy, r]) => {
        oval(c, m * dx, m * dy, m * r, m * r * 0.85);
        c.fill();
      });
      c.fillStyle = 'rgba(255, 255, 255, 0.55)';
      oval(c, -m * 0.014, -m * 0.072, m * 0.012, m * 0.006, -0.5);
      c.fill();
    } else if (id === 'cup') {
      /* handle */
      c.beginPath();
      c.arc(m * 0.04, -m * 0.045, m * 0.03, -1.1, 1.2);
      paint(c, null, OUTLINE, lw * 2.2);
      c.beginPath();
      c.arc(m * 0.04, -m * 0.045, m * 0.03, -1.1, 1.2);
      paint(c, null, '#fff1de', lw * 1.1);
      /* mug body */
      roundedRect(c, -m * 0.044, -m * 0.085, m * 0.084, m * 0.082, m * 0.022);
      paint(c, '#fff1de', OUTLINE, lw);
      /* heart */
      c.fillStyle = '#f38b7e';
      c.beginPath();
      c.moveTo(0, -m * 0.04);
      c.bezierCurveTo(-m * 0.03, -m * 0.062, -m * 0.024, -m * 0.015, 0, -m * 0.014);
      c.bezierCurveTo(m * 0.024, -m * 0.015, m * 0.03, -m * 0.062, 0, -m * 0.04);
      c.fill();
      /* rim + steam */
      oval(c, 0, -m * 0.085, m * 0.044, m * 0.015);
      paint(c, '#f5c99e', OUTLINE, lw * 0.8);
      c.strokeStyle = 'rgba(255, 250, 235, 0.78)';
      c.lineWidth = Math.max(2, m * 0.008);
      c.lineCap = 'round';
      [[-0.016, 0], [0.016, 0.6]].forEach(([dx, phase], i) => {
        if (model.reduced) return;
        c.beginPath();
        c.moveTo(dx * m, -m * 0.105);
        c.bezierCurveTo(
          (dx + Math.sin(model.time * 2.2 + phase + i) * 0.018) * m, -m * 0.13,
          (dx - Math.sin(model.time * 2.2 + phase) * 0.018) * m, -m * 0.153,
          dx * m, -m * 0.178
        );
        c.stroke();
      });
    } else if (id === 'bowl') {
      /* pet bowl */
      c.beginPath();
      c.moveTo(-m * 0.075, -m * 0.038);
      c.quadraticCurveTo(-m * 0.068, m * 0.01, -m * 0.03, m * 0.022);
      c.lineTo(m * 0.03, m * 0.022);
      c.quadraticCurveTo(m * 0.068, m * 0.01, m * 0.075, -m * 0.038);
      c.closePath();
      paint(c, '#7fd7cf', OUTLINE, lw);
      oval(c, 0, -m * 0.038, m * 0.075, m * 0.022);
      paint(c, '#d9f5ee', OUTLINE, lw * 0.8);
      /* kibble */
      c.fillStyle = '#a5693f';
      [[-0.032, -0.042], [-0.01, -0.046], [0.014, -0.04], [0.036, -0.044], [0.004, -0.034], [-0.024, -0.033]].forEach(([dx, dy]) => {
        oval(c, m * dx, m * dy, m * 0.013, m * 0.01);
        c.fill();
      });
      /* little fish */
      c.fillStyle = '#fff6e1';
      oval(c, -m * 0.006, m * 0.001, m * 0.022, m * 0.011);
      c.fill();
      c.beginPath();
      c.moveTo(m * 0.012, m * 0.001);
      c.lineTo(m * 0.03, -m * 0.008);
      c.lineTo(m * 0.03, m * 0.01);
      c.closePath();
      c.fill();
    } else if (id === 'toy') {
      /* bell ball */
      oval(c, 0, -m * 0.03, m * 0.052, m * 0.052);
      paint(c, '#ffcd5d', OUTLINE, lw);
      c.beginPath();
      c.moveTo(-m * 0.046, -m * 0.016);
      c.quadraticCurveTo(0, -m * 0.038, m * 0.046, -m * 0.016);
      c.strokeStyle = '#f08354';
      c.lineWidth = lw * 1.5;
      c.stroke();
      oval(c, 0, -m * 0.006, m * 0.011, m * 0.011);
      paint(c, '#b25a36', OUTLINE, lw * 0.5);
      c.beginPath();
      c.moveTo(0, -m * 0.004);
      c.lineTo(0, m * 0.008);
      c.strokeStyle = OUTLINE;
      c.lineWidth = lw * 0.6;
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.62)';
      oval(c, -m * 0.02, -m * 0.052, m * 0.014, m * 0.008, -0.6);
      c.fill();
      if (wobble > 0.08) {
        c.strokeStyle = 'rgba(190, 120, 50, 0.6)';
        c.lineWidth = lw * 0.7;
        [[-0.075, -0.07, -0.068, -0.038], [0.075, -0.07, 0.068, -0.038], [-0.08, -0.025, -0.07, -0.008]].forEach(([x1, y1, x2, y2]) => {
          c.beginPath();
          c.moveTo(m * x1, m * y1);
          c.lineTo(m * x2, m * y2);
          c.stroke();
        });
      }
    } else if (id === 'box') {
      /* cardboard box */
      roundedRect(c, -m * 0.085, -m * 0.092, m * 0.17, m * 0.105, m * 0.016);
      paint(c, '#e8b57f', OUTLINE, lw);
      c.beginPath();
      c.moveTo(-m * 0.085, -m * 0.07);
      c.lineTo(-m * 0.115, -m * 0.11);
      c.lineTo(-m * 0.035, -m * 0.108);
      c.lineTo(-m * 0.02, -m * 0.078);
      c.closePath();
      paint(c, '#f5ca97', OUTLINE, lw * 0.9);
      c.beginPath();
      c.moveTo(m * 0.085, -m * 0.07);
      c.lineTo(m * 0.115, -m * 0.11);
      c.lineTo(m * 0.035, -m * 0.108);
      c.lineTo(m * 0.02, -m * 0.078);
      c.closePath();
      paint(c, '#f5ca97', OUTLINE, lw * 0.9);
      c.fillStyle = 'rgba(165, 105, 63, 0.5)';
      roundedRect(c, -m * 0.026, -m * 0.096, m * 0.052, m * 0.02, m * 0.006);
      c.fill();
      /* paw print */
      c.fillStyle = 'rgba(120, 72, 40, 0.45)';
      oval(c, 0, -m * 0.032, m * 0.018, m * 0.015);
      c.fill();
      [[-0.024, -0.05], [-0.008, -0.06], [0.01, -0.06], [0.026, -0.048]].forEach(([dx, dy]) => {
        oval(c, m * dx, m * dy, m * 0.007, m * 0.0075);
        c.fill();
      });
    }
    c.restore();
  }

  /* ------------------------------------------------------------------------
     Cat
     ------------------------------------------------------------------------ */
  function drawCat(c, cat, model) {
    const R = model.catR;
    const lw = Math.max(2.6, R * 0.072);
    const pose = updatePose(cat, model.dt);
    const t = model.time;
    const facing = cat.facing >= 0 ? 1 : -1;
    const x = cat.x * model.W;
    const y = cat.y * model.H;

    /* grounded shadow */
    c.save();
    c.fillStyle = 'rgba(96, 55, 32, 0.22)';
    oval(c, x, y + R * 0.04, R * 1.05 * (cat.carried ? 0.75 : 1), R * 0.27);
    c.fill();
    c.restore();

    c.save();
    c.translate(x, y);
    if (cat.carried) {
      c.translate(0, -R * 0.55);
      c.rotate(cat.struggle ? Math.sin(t * 27) * 0.11 : Math.sin(t * 4.5) * 0.035);
    }
    if (pose.tremble > 0.01 && !model.reduced) {
      c.translate(Math.sin(t * 52) * R * 0.032 * pose.tremble, Math.cos(t * 44) * R * 0.012 * pose.tremble);
    }
    c.scale(facing, 1);

    const breath = model.reduced ? 1 : 1 + Math.sin(t * 2.4) * 0.012;
    const squash = pose.bodySquash * breath;
    const stretch = pose.bodyStretch;
    const crouchDrop = pose.crouch * R * 0.25;
    const bodyY = -R * 0.68 + crouchDrop * 0.55;
    const headX = R * (0.44 + pose.bodyStretch * 0.06);
    const headY = -R * 1.18 + crouchDrop + pose.headY * R;
    const headR = R * 0.76;

    /* ---- tail (behind body) ---- */
    c.save();
    const tailBaseX = -R * 0.88;
    const tailBaseY = bodyY + R * 0.14;
    const tailLift = pose.tailLift;
    const tailSway = model.reduced ? 0 : Math.sin(t * (2.2 * pose.tailSpeed)) * R * (0.18 + (pose.tailSpeed - 1) * 0.07);
    const puff = cat.action === 'hiss' || cat.action === 'fear' ? 1.45 : 1;
    const tailPts = [];
    for (let i = 0; i <= 6; i += 1) {
      const u = i / 6;
      const px = tailBaseX - u * R * 0.95 - Math.sin(u * Math.PI) * R * 0.25;
      const py = tailBaseY - Math.pow(u, 0.86) * R * 1.3 * tailLift + Math.sin(u * Math.PI * 1.15) * tailSway - u * u * R * 0.06;
      tailPts.push([px, py]);
    }
    for (let pass = 0; pass < 2; pass += 1) {
      c.beginPath();
      c.moveTo(tailPts[0][0], tailPts[0][1]);
      for (let i = 1; i < tailPts.length; i += 1) {
        const prev = tailPts[i - 1];
        const cur = tailPts[i];
        const mx = (prev[0] + cur[0]) / 2;
        const my = (prev[1] + cur[1]) / 2;
        c.quadraticCurveTo(prev[0], prev[1], mx, my);
      }
      c.lineTo(tailPts[tailPts.length - 1][0], tailPts[tailPts.length - 1][1]);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.lineWidth = (pass === 0 ? R * 0.26 : R * 0.14) * puff;
      c.strokeStyle = pass === 0 ? OUTLINE : '#f4a04b';
      c.stroke();
    }
    /* tail stripes */
    if (puff < 1.2) {
      c.strokeStyle = '#d97a34';
      c.lineWidth = R * 0.045;
      c.lineCap = 'round';
      [3, 4, 5].forEach((idx) => {
        const [tx, ty] = tailPts[idx];
        const prev = tailPts[idx - 1];
        const ang = Math.atan2(ty - prev[1], tx - prev[0]) + Math.PI / 2;
        c.beginPath();
        c.moveTo(tx - Math.cos(ang) * R * 0.05, ty - Math.sin(ang) * R * 0.05);
        c.lineTo(tx + Math.cos(ang) * R * 0.05, ty + Math.sin(ang) * R * 0.05);
        c.stroke();
      });
    }
    c.restore();

    /* ---- back paws ---- */
    const pawLen = R * 0.46;
    const pawH = R * 0.27;
    const pawFrontY = -R * 0.16 - Math.sin(pose.pawFront * Math.PI) * R * 0.24;
    const pawBackY = -R * 0.14 - Math.sin(pose.pawBack * Math.PI) * R * 0.18;
    roundedRect(c, -R * 0.88, pawBackY - pawH / 2 + (cat.carried ? R * 0.1 : 0), pawLen, pawH, pawH * 0.5);
    paint(c, '#f3a04c', OUTLINE, lw);
    roundedRect(c, -R * 0.24, pawBackY - pawH / 2 + R * 0.03 + (cat.carried ? R * 0.08 : 0), pawLen * 0.94, pawH, pawH * 0.5);
    paint(c, '#e88d3f', OUTLINE, lw);

    /* ---- body ---- */
    c.save();
    c.translate(-R * 0.16, bodyY);
    c.scale(stretch, squash);
    oval(c, 0, 0, R * 0.98, R * 0.72);
    const bodyGrad = c.createLinearGradient(0, -R * 0.7, 0, R * 0.72);
    bodyGrad.addColorStop(0, '#ffb45f');
    bodyGrad.addColorStop(0.55, '#f59a44');
    bodyGrad.addColorStop(1, '#e78439');
    paint(c, bodyGrad, OUTLINE, lw);
    /* body stripes */
    c.save();
    oval(c, 0, 0, R * 0.98, R * 0.72);
    c.clip();
    c.strokeStyle = '#d97a34';
    c.lineWidth = R * 0.095;
    c.lineCap = 'round';
    [-0.52, -0.2, 0.14].forEach((sx, i) => {
      c.beginPath();
      c.moveTo(sx * R - R * 0.08, -R * 0.7);
      c.quadraticCurveTo(sx * R + R * 0.06, -R * 0.32, sx * R - R * 0.03, -R * 0.04);
      c.stroke();
    });
    /* belly */
    oval(c, R * 0.16, R * 0.32, R * 0.56, R * 0.36);
    c.fillStyle = '#ffe7c4';
    c.fill();
    c.restore();
    c.restore();

    /* ---- collar + bell ---- */
    const collarY = bodyY - R * 0.42 + crouchDrop * 0.15;
    c.save();
    c.translate(R * 0.27, collarY);
    c.rotate(-0.12);
    roundedRect(c, -R * 0.42, -R * 0.09, R * 0.78, R * 0.18, R * 0.09);
    paint(c, '#5cc9bf', OUTLINE, lw * 0.85);
    const bellSwing = model.reduced ? 0 : Math.sin(t * 5.2) * 0.16;
    c.save();
    c.translate(R * 0.18, R * 0.13 + Math.abs(bellSwing) * R * 0.08);
    c.rotate(bellSwing);
    oval(c, 0, 0, R * 0.115, R * 0.115);
    paint(c, '#ffd15c', OUTLINE, lw * 0.65);
    c.strokeStyle = OUTLINE;
    c.lineWidth = lw * 0.45;
    c.beginPath();
    c.moveTo(-R * 0.06, 0);
    c.lineTo(R * 0.06, 0);
    c.stroke();
    oval(c, 0, R * 0.035, R * 0.028, R * 0.028);
    c.fillStyle = OUTLINE;
    c.fill();
    c.restore();
    c.restore();

    /* ---- front paws ---- */
    const frontPawX = R * 0.44;
    roundedRect(c, frontPawX - pawLen * 0.35, pawFrontY - pawH / 2, pawLen, pawH, pawH * 0.5);
    paint(c, '#ffb05c', OUTLINE, lw);
    roundedRect(c, R * 0.08, pawBackY - pawH / 2 + R * 0.02, pawLen * 0.92, pawH, pawH * 0.5);
    paint(c, '#f39a45', OUTLINE, lw);
    /* toe lines */
    c.strokeStyle = 'rgba(85, 52, 36, 0.4)';
    c.lineWidth = lw * 0.45;
    [frontPawX + pawLen * 0.18, frontPawX + pawLen * 0.32].forEach((tx) => {
      c.beginPath();
      c.moveTo(tx, pawFrontY + pawH * 0.12);
      c.lineTo(tx, pawFrontY + pawH * 0.34);
      c.stroke();
    });

    /* ---- head ---- */
    c.save();
    c.translate(headX, headY);
    c.rotate(pose.headTilt + Math.sin(t * 1.7) * 0.012 + (pose.joy > 0.5 && !model.reduced ? Math.sin(t * 7.5) * 0.025 : 0));
    const R2 = headR;

    /* ears behind head circle */
    const drawEar = (side, isNear) => {
      // side: -1 = back ear (left on screen), +1 = front ear
      const baseX = side * R2 * 0.52 - R2 * 0.08;
      const baseY = -R2 * 0.62;
      const back = pose.earBack;
      const perk = pose.earPerk;
      c.save();
      c.translate(baseX, baseY);
      c.rotate(side * (-0.12 - perk * 0.12) + side * back * 0.56 + (model.reduced ? 0 : Math.sin(t * 2.1 + side) * 0.02 * (1 + back)));
      const earH = R2 * 0.62;
      const earW = R2 * 0.46;
      c.beginPath();
      c.moveTo(-earW * 0.5, earH * 0.32);
      c.quadraticCurveTo(-earW * 0.52, -earH * 0.55, 0, -earH);
      c.quadraticCurveTo(earW * 0.55, -earH * 0.5, earW * 0.5, earH * 0.32);
      c.closePath();
      paint(c, isNear ? '#ffae59' : '#f59c47', OUTLINE, lw);
      c.beginPath();
      c.moveTo(-earW * 0.24, earH * 0.15);
      c.quadraticCurveTo(-earW * 0.25, -earH * 0.3, 0, -earH * 0.62);
      c.quadraticCurveTo(earW * 0.28, -earH * 0.28, earW * 0.24, earH * 0.15);
      c.closePath();
      paint(c, '#ffc7c0', null);
      c.restore();
    };
    drawEar(-1, false);
    drawEar(1, true);

    /* head circle */
    oval(c, 0, 0, R2 * 1.02, R2 * 0.94);
    const headGrad = c.createLinearGradient(0, -R2, 0, R2);
    headGrad.addColorStop(0, '#ffbd69');
    headGrad.addColorStop(0.6, '#f8a24d');
    headGrad.addColorStop(1, '#ee8c3e');
    paint(c, headGrad, OUTLINE, lw);
    /* cheek fluff */
    c.beginPath();
    c.moveTo(-R2 * 0.92, R2 * 0.18);
    c.lineTo(-R2 * 1.16, R2 * 0.34);
    c.lineTo(-R2 * 0.88, R2 * 0.46);
    c.closePath();
    paint(c, '#f8a24d', OUTLINE, lw * 0.85);
    c.beginPath();
    c.moveTo(R2 * 0.96, R2 * 0.18);
    c.lineTo(R2 * 1.18, R2 * 0.32);
    c.lineTo(R2 * 0.9, R2 * 0.46);
    c.closePath();
    paint(c, '#f8a24d', OUTLINE, lw * 0.85);

    /* forehead stripes */
    c.strokeStyle = '#d97a34';
    c.lineWidth = R2 * 0.105;
    c.lineCap = 'round';
    [[-0.2, 0.88], [0.04, 0.94], [0.28, 0.86]].forEach(([sx, len], i) => {
      c.beginPath();
      c.moveTo(sx * R2, -R2 * 0.86);
      c.quadraticCurveTo((sx + 0.04) * R2, -R2 * 0.86 + R2 * 0.2, sx * R2 + (i - 1) * R2 * 0.03, -R2 * 0.86 + R2 * len * 0.34);
      c.stroke();
    });

    /* muzzle */
    oval(c, R2 * 0.36, R2 * 0.32, R2 * 0.45, R2 * 0.3);
    c.fillStyle = '#fff0d6';
    c.fill();
    oval(c, -R2 * 0.1, R2 * 0.34, R2 * 0.3, R2 * 0.26);
    c.fillStyle = '#fff0d6';
    c.fill();

    /* blush */
    c.fillStyle = `rgba(255, 125, 112, ${0.34 + pose.joy * 0.2})`;
    oval(c, -R2 * 0.58, R2 * 0.34, R2 * 0.2, R2 * 0.12);
    c.fill();
    oval(c, R2 * 0.82, R2 * 0.32, R2 * 0.15, R2 * 0.1);
    c.fill();

    /* eyes */
    const blink = cat.blink > 0 ? 0.12 : 1;
    const eyeOpen = clamp(pose.eyeOpen * blink, 0.08, 1.25);
    const eyeY = -R2 * 0.04;
    const eyeXs = [-R2 * 0.08, R2 * 0.56];
    const happyClosed = eyeOpen < 0.34 || cat.blink > 0;
    eyeXs.forEach((ex, idx) => {
      const isNearEye = idx === 1;
      if (happyClosed) {
        c.strokeStyle = OUTLINE;
        c.lineWidth = lw * 1.25;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(ex, eyeY + R2 * 0.08, R2 * 0.22, Math.PI * 1.12, Math.PI * 1.88);
        c.stroke();
        return;
      }
      const rx = R2 * (isNearEye ? 0.235 : 0.215);
      const ry = R2 * 0.275 * eyeOpen;
      oval(c, ex, eyeY, rx, ry);
      c.fillStyle = '#3b2418';
      c.fill();
      /* amber iris lower half */
      c.save();
      oval(c, ex, eyeY, rx, ry);
      c.clip();
      const iris = c.createLinearGradient(0, eyeY, 0, eyeY + ry);
      iris.addColorStop(0, '#b56b2e');
      iris.addColorStop(1, '#ffbf52');
      c.fillStyle = iris;
      oval(c, ex, eyeY + ry * 0.25, rx * 0.9, ry * 0.68);
      c.fill();
      /* pupil */
      const pr = R2 * 0.072 * (0.7 + pose.pupil * 0.75);
      c.fillStyle = '#23130c';
      oval(c, ex + R2 * 0.015, eyeY + ry * 0.05, pr * (pose.pupil < 0.45 ? 0.55 : 1), pr * 1.22);
      c.fill();
      c.restore();
      /* highlights */
      c.fillStyle = '#fffdf5';
      oval(c, ex - rx * 0.32, eyeY - ry * 0.42, rx * 0.32, ry * 0.3);
      c.fill();
      oval(c, ex + rx * 0.34, eyeY + ry * 0.28, rx * 0.15, ry * 0.14);
      c.fill();
      c.strokeStyle = OUTLINE;
      c.lineWidth = lw * 0.95;
      oval(c, ex, eyeY, rx, ry);
      c.stroke();
    });

    /* nose */
    c.beginPath();
    c.moveTo(R2 * 0.29, R2 * 0.24);
    c.quadraticCurveTo(R2 * 0.37, R2 * 0.21, R2 * 0.45, R2 * 0.24);
    c.quadraticCurveTo(R2 * 0.4, R2 * 0.35, R2 * 0.37, R2 * 0.35);
    c.quadraticCurveTo(R2 * 0.33, R2 * 0.35, R2 * 0.29, R2 * 0.24);
    c.closePath();
    paint(c, '#f58a86', OUTLINE, lw * 0.55);

    /* mouth variants */
    const mouthX = R2 * 0.37;
    const mouthY = R2 * 0.4;
    c.strokeStyle = OUTLINE;
    c.lineWidth = lw * 0.82;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    if (pose.mouth === 'smile') {
      c.beginPath();
      c.moveTo(mouthX, mouthY);
      c.quadraticCurveTo(mouthX - R2 * 0.1, mouthY + R2 * 0.11, mouthX - R2 * 0.18, mouthY + R2 * 0.03);
      c.moveTo(mouthX, mouthY);
      c.quadraticCurveTo(mouthX + R2 * 0.1, mouthY + R2 * 0.1, mouthX + R2 * 0.16, mouthY + R2 * 0.02);
      c.stroke();
    } else if (pose.mouth === 'focus') {
      c.beginPath();
      c.moveTo(mouthX - R2 * 0.12, mouthY + R2 * 0.06);
      c.quadraticCurveTo(mouthX, mouthY + R2 * 0.02, mouthX + R2 * 0.12, mouthY + R2 * 0.06);
      c.stroke();
    } else if (pose.mouth === 'oh' || pose.mouth === 'openSmile') {
      const open = pose.mouth === 'openSmile' ? 0.55 + pose.mouthOpen * 0.45 : 0.5;
      oval(c, mouthX, mouthY + R2 * 0.08, R2 * 0.15, R2 * 0.12 * open);
      paint(c, '#8f3a3a', OUTLINE, lw * 0.72);
      oval(c, mouthX, mouthY + R2 * 0.08 + R2 * 0.05 * open, R2 * 0.085, R2 * 0.06 * open);
      c.fillStyle = '#ff9d9d';
      c.fill();
    } else if (pose.mouth === 'hiss') {
      c.beginPath();
      c.moveTo(mouthX - R2 * 0.2, mouthY + R2 * 0.02);
      c.quadraticCurveTo(mouthX, mouthY - R2 * 0.06, mouthX + R2 * 0.2, mouthY + R2 * 0.02);
      c.quadraticCurveTo(mouthX + R2 * 0.11, mouthY + R2 * 0.24, mouthX, mouthY + R2 * 0.24);
      c.quadraticCurveTo(mouthX - R2 * 0.11, mouthY + R2 * 0.24, mouthX - R2 * 0.2, mouthY + R2 * 0.02);
      c.closePath();
      paint(c, '#8f3a3a', OUTLINE, lw * 0.78);
      c.fillStyle = '#ffa1a1';
      c.beginPath();
      c.moveTo(mouthX - R2 * 0.1, mouthY + R2 * 0.16);
      c.quadraticCurveTo(mouthX, mouthY + R2 * 0.08, mouthX + R2 * 0.1, mouthY + R2 * 0.16);
      c.quadraticCurveTo(mouthX, mouthY + R2 * 0.26, mouthX - R2 * 0.1, mouthY + R2 * 0.16);
      c.fill();
      /* little fangs */
      c.fillStyle = '#fffdf5';
      [[-0.13, 0.07], [0.11, 0.07]].forEach(([dx, dy]) => {
        c.beginPath();
        c.moveTo(mouthX + R2 * dx, mouthY + R2 * dy);
        c.lineTo(mouthX + R2 * (dx + 0.045), mouthY + R2 * (dy + 0.01));
        c.lineTo(mouthX + R2 * (dx + 0.02), mouthY + R2 * (dy + 0.105));
        c.closePath();
        c.fill();
      });
      /* hiss lines */
      if (!model.reduced) {
        c.strokeStyle = 'rgba(255, 250, 235, 0.9)';
        c.lineWidth = lw * 0.8;
        [[0.62, 0.32, 0.83, 0.24], [0.66, 0.48, 0.9, 0.52], [0.62, 0.64, 0.82, 0.74]].forEach(([x1, y1, x2, y2], i) => {
          const jiggle = Math.sin(t * 34 + i) * 0.035;
          c.beginPath();
          c.moveTo(R2 * x1, R2 * (y1 + jiggle));
          c.lineTo(R2 * x2, R2 * (y2 + jiggle));
          c.stroke();
        });
      }
    } else if (pose.mouth === 'grit') {
      c.beginPath();
      c.moveTo(mouthX - R2 * 0.15, mouthY + R2 * 0.08);
      c.quadraticCurveTo(mouthX, mouthY + R2 * 0.16, mouthX + R2 * 0.15, mouthY + R2 * 0.08);
      c.stroke();
      c.beginPath();
      c.moveTo(mouthX - R2 * 0.07, mouthY + R2 * 0.09);
      c.lineTo(mouthX - R2 * 0.02, mouthY + R2 * 0.17);
      c.lineTo(mouthX + R2 * 0.03, mouthY + R2 * 0.09);
      c.lineTo(mouthX + R2 * 0.08, mouthY + R2 * 0.16);
      c.stroke();
    } else {
      /* wobble / wobbly sad mouth */
      c.beginPath();
      c.moveTo(mouthX - R2 * 0.14, mouthY + R2 * 0.12);
      c.quadraticCurveTo(mouthX - R2 * 0.08, mouthY + R2 * 0.02, mouthX, mouthY + R2 * 0.1);
      c.quadraticCurveTo(mouthX + R2 * 0.08, mouthY + R2 * 0.18, mouthX + R2 * 0.14, mouthY + R2 * 0.06);
      c.stroke();
    }

    /* whiskers */
    c.strokeStyle = 'rgba(85, 52, 36, 0.52)';
    c.lineWidth = lw * 0.42;
    const twitch = model.reduced ? 0 : Math.sin(t * 1.3) * R2 * 0.02;
    [[-0.28, 0.2, -0.78, 0.08], [-0.26, 0.34, -0.8, 0.36], [-0.24, 0.46, -0.72, 0.62], [0.72, 0.2, 1.12, 0.05], [0.74, 0.34, 1.16, 0.34], [0.7, 0.46, 1.08, 0.62]].forEach(([x1, y1, x2, y2], i) => {
      c.beginPath();
      c.moveTo(R2 * x1, R2 * y1 + twitch * (i % 2));
      c.quadraticCurveTo(R2 * (x1 * 0.4 + x2 * 0.6), R2 * (y1 + y2) / 2 - R2 * 0.04, R2 * x2, R2 * y2 + twitch * (i % 2));
      c.stroke();
    });

    /* startled sweat / tear for fear/fail */
    if (cat.action === 'fear' || cat.action === 'fail' || (cat.action === 'carry' && cat.struggle)) {
      const dropX = R2 * 1.02;
      const dropY = -R2 * 0.34 + (model.reduced ? 0 : Math.sin(t * 9) * R2 * 0.05);
      c.beginPath();
      c.moveTo(dropX, dropY - R2 * 0.13);
      c.quadraticCurveTo(dropX + R2 * 0.1, dropY + R2 * 0.03, dropX, dropY + R2 * 0.09);
      c.quadraticCurveTo(dropX - R2 * 0.1, dropY + R2 * 0.03, dropX, dropY - R2 * 0.13);
      c.closePath();
      paint(c, '#b6ecff', '#527795', lw * 0.55);
    }
    c.restore(); /* head */

    /* carried wiggle marks */
    if (cat.carried && cat.struggle && !model.reduced) {
      c.strokeStyle = 'rgba(85, 52, 36, 0.45)';
      c.lineWidth = lw * 0.7;
      c.lineCap = 'round';
      [[-R * 1.15, -R * 1.2], [R * 1.18, -R * 1.05], [-R * 1.0, -R * 1.55]].forEach(([sx, sy], i) => {
        const wob = Math.sin(t * 20 + i) * R * 0.06;
        c.beginPath();
        c.arc(sx, sy, R * 0.23, wob, wob + 1.25);
        c.stroke();
      });
    }
    c.restore();
  }

  /* ------------------------------------------------------------------------
     Mouse
     ------------------------------------------------------------------------ */
  function drawMouse(c, mouse, model) {
    const m = model.minDim;
    const R = model.catR;
    const typeScale = mouse.type === 'bruiser' ? 1.36 : mouse.type === 'squeaker' ? 1.08 : 1;
    const r = model.mouseBaseR * typeScale;
    const lw = Math.max(2.1, r * 0.15);
    const x = mouse.x * model.W;
    const y = mouse.y * model.H;
    const t = model.time + mouse.seed;
    const facing = mouse.facing >= 0 ? 1 : -1;
    const state = mouse.state;
    const palette = mouse.type === 'squeaker'
      ? { body: '#f6dcc0', belly: '#fff3e2', ear: '#ffc4bf', line: '#4a342f', accent: '#f39a8e' }
      : mouse.type === 'bruiser'
        ? { body: '#9297ad', belly: '#c7cbdc', ear: '#e8a8ae', line: '#332c40', accent: '#e0605e' }
        : { body: '#bcc9dd', belly: '#e8f0fb', ear: '#ffc6c8', line: '#3a3549', accent: '#8fb9dc' };

    if (mouse.state === 'caught' && mouse.fade <= 0) return;

    c.save();
    c.globalAlpha = state === 'caught' || state === 'escaped' ? clamp(mouse.fade, 0, 1) : 1;
    c.translate(x, y);
    /* 与猫重叠时给老鼠垫一圈奶油色贴纸底，避免在橘猫身上融掉 */
    if (model.cat && state !== 'caught' && state !== 'escaped') {
      const cdx = (mouse.x - model.cat.x) * model.W;
      const cdy = (mouse.y - model.cat.y) * model.H - model.catR * 0.45;
      if (Math.hypot(cdx, cdy) <= model.catR * 1.78) {
        oval(c, 0, -r * 0.64, r * 1.66, r * 1.46);
        c.fillStyle = 'rgba(255, 249, 236, 0.94)';
        c.fill();
        c.strokeStyle = 'rgba(82, 49, 31, 0.62)';
        c.lineWidth = Math.max(2, r * 0.13);
        c.stroke();
      }
    }
    /* shadow */
    c.fillStyle = 'rgba(96, 55, 32, 0.22)';
    oval(c, 0, r * 0.06, r * 0.95, r * 0.28);
    c.fill();
    if (state === 'enter') {
      /* 探出—钻出：从洞口里弹出来，0.65 秒内从 62% 放大到 100% */
      const p = clamp(1 - mouse.timer / 0.65, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const pop = 0.62 + eased * 0.38;
      c.globalAlpha *= clamp(0.45 + eased * 0.55, 0, 1);
      c.translate(0, (1 - eased) * r * 0.95);
      c.scale(pop, pop);
    } else if (state === 'caught') {
      c.translate(0, -r * 1.1 * (1 - mouse.fade));
      c.rotate(Math.sin(t * 8) * 0.14);
    } else if (state === 'tense' || state === 'startle') {
      c.translate(Math.sin(t * (state === 'startle' ? 46 : 56)) * r * (state === 'startle' ? 0.095 : 0.07), 0);
    } else if (state === 'freeze') {
      c.rotate(Math.sin(t * 3.2) * 0.015);
    } else if (state === 'counter') {
      c.scale(1.1, 1.08);
    }
    c.scale(facing, 1);

    const stretch = state === 'flee' ? 1.25 : state === 'counter' ? 1.08 : 1;
    const bounce = state === 'flee' && !model.reduced ? Math.abs(Math.sin(t * 16)) * r * 0.12 : 0;
    c.translate(0, -bounce);

    /* tail */
    c.strokeStyle = palette.line;
    c.lineWidth = lw * 0.85;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-r * 0.72, -r * 0.36);
    c.bezierCurveTo(
      -r * 1.25, -r * (0.3 + Math.sin(t * (state === 'flee' ? 18 : 4)) * 0.08),
      -r * 1.55, -r * (0.78 + Math.sin(t * 5) * 0.12),
      -r * 1.18, -r * (0.95 + Math.sin(t * 4.2) * 0.08)
    );
    c.stroke();
    c.strokeStyle = palette.ear;
    c.lineWidth = lw * 0.38;
    c.beginPath();
    c.moveTo(-r * 0.72, -r * 0.36);
    c.bezierCurveTo(-r * 1.25, -r * 0.3, -r * 1.55, -r * 0.78, -r * 1.18, -r * 0.95);
    c.stroke();

    /* feet */
    roundedRect(c, -r * 0.42, -r * 0.18, r * 0.42, r * 0.24, r * 0.12);
    paint(c, palette.body, palette.line, lw);
    roundedRect(c, r * 0.18, -r * 0.18, r * 0.42, r * 0.24, r * 0.12);
    paint(c, palette.belly, palette.line, lw);

    /* body bean */
    c.save();
    c.translate(-r * 0.08, -r * 0.56);
    c.scale(stretch, state === 'freeze' ? 1.14 : 1);
    oval(c, 0, 0, r * 0.74, r * 0.62);
    paint(c, palette.body, palette.line, lw);
    oval(c, r * 0.14, r * 0.16, r * 0.46, r * 0.36);
    c.fillStyle = palette.belly;
    c.fill();
    c.restore();

    /* ears behind head */
    const earBob = state === 'alert' || state === 'freeze' || state === 'startle' ? 1 : 0;
    [[-r * 0.12, -r * 1.12, 0.35, -1], [r * 0.5, -r * 1.18, 0.3, 1]].forEach(([ex, ey, er, side]) => {
      oval(c, ex, ey + earBob * r * 0.02, r * er, r * er);
      paint(c, palette.body, palette.line, lw);
      oval(c, ex + side * r * 0.02, ey + r * 0.02, r * er * 0.55, r * er * 0.55);
      c.fillStyle = palette.ear;
      c.fill();
    });

    /* head */
    oval(c, r * 0.34, -r * 0.84, r * 0.56, r * 0.52);
    paint(c, palette.body, palette.line, lw);
    /* type accessories */
    if (mouse.type === 'squeaker') {
      /* little bow */
      c.fillStyle = palette.accent;
      c.strokeStyle = palette.line;
      c.lineWidth = lw * 0.7;
      [0, 1].forEach((i) => {
        c.beginPath();
        c.moveTo(r * 0.12, -r * 1.32);
        c.quadraticCurveTo(r * (-0.02 + i * 0.26), -r * 1.56, r * (0.12 + i * 0.14), -r * 1.32);
        c.closePath();
        c.fill();
        c.stroke();
      });
    }
    if (mouse.type === 'bruiser') {
      /* red bandana */
      c.beginPath();
      c.moveTo(-r * 0.42, -r * 0.44);
      c.quadraticCurveTo(0, -r * 0.28, r * 0.5, -r * 0.42);
      c.lineTo(r * 0.32, -r * 0.14);
      c.quadraticCurveTo(0, -r * 0.06, -r * 0.22, -r * 0.16);
      c.closePath();
      paint(c, palette.accent, palette.line, lw * 0.8);
    }

    /* eyes */
    const eyeY = -r * 0.9;
    const wide = state === 'freeze' || state === 'tense' || state === 'fear' || state === 'startle';
    const eyeR = r * (wide ? 0.16 : 0.125);
    const eyes = state === 'counter' ? [r * 0.2, r * 0.62] : [r * 0.2, r * 0.56];
    eyes.forEach((ex, idx) => {
      if (state === 'freeze') {
        oval(c, ex, eyeY, eyeR * 1.1, eyeR * 1.1);
        paint(c, '#fffdf7', palette.line, lw * 0.7);
        oval(c, ex, eyeY, eyeR * 0.28, eyeR * 0.28);
        c.fillStyle = palette.line;
        c.fill();
      } else {
        oval(c, ex, eyeY, eyeR, eyeR * (state === 'flee' ? 1.2 : 1));
        c.fillStyle = palette.line;
        c.fill();
        c.fillStyle = '#fffdf7';
        oval(c, ex - eyeR * 0.3, eyeY - eyeR * 0.35, eyeR * 0.36, eyeR * 0.36);
        c.fill();
      }
    });
    /* eyebrows for bruiser counter */
    if (state === 'counter') {
      c.strokeStyle = palette.line;
      c.lineWidth = lw * 1.1;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(r * 0.08, -r * 1.16);
      c.lineTo(r * 0.28, -r * 1.04);
      c.moveTo(r * 0.72, -r * 1.16);
      c.lineTo(r * 0.52, -r * 1.04);
      c.stroke();
    }

    /* nose + mouth */
    oval(c, r * 0.78, -r * 0.74, r * 0.085, r * 0.07);
    c.fillStyle = palette.accent;
    c.fill();
    c.strokeStyle = palette.line;
    c.lineWidth = lw * 0.75;
    c.lineCap = 'round';
    if (state === 'flee' || state === 'call' || state === 'counter' || state === 'startle') {
      oval(c, r * 0.54, -r * 0.58, r * 0.14, r * 0.13);
      paint(c, '#7a3a3f', palette.line, lw * 0.65);
      if (state === 'counter') {
        c.fillStyle = '#fffdf7';
        c.beginPath();
        c.moveTo(r * 0.44, -r * 0.6);
        c.lineTo(r * 0.49, -r * 0.48);
        c.lineTo(r * 0.54, -r * 0.6);
        c.closePath();
        c.fill();
      }
    } else if (state === 'freeze') {
      c.beginPath();
      c.moveTo(r * 0.54, -r * 0.62);
      c.lineTo(r * 0.54, -r * 0.52);
      c.stroke();
    } else if (state === 'tense') {
      c.beginPath();
      c.moveTo(r * 0.46, -r * 0.56);
      c.quadraticCurveTo(r * 0.54, -r * 0.62, r * 0.62, -r * 0.56);
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(r * 0.56, -r * 0.62);
      c.quadraticCurveTo(r * 0.64, -r * 0.56, r * 0.7, -r * 0.62);
      c.stroke();
    }

    /* whiskers */
    c.strokeStyle = 'rgba(60, 45, 50, 0.45)';
    c.lineWidth = lw * 0.38;
    [[0.8, -r * 0.76, 1.18, -r * 0.86], [0.8, -r * 0.7, 1.2, -r * 0.64], [0.08, -r * 0.76, -0.24, -r * 0.86], [0.08, -r * 0.7, -0.26, -r * 0.64]].forEach(([x1, y1, x2, y2]) => {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    });

    /* stolen food */
    if (mouse.hasFood) {
      c.save();
      c.translate(r * 0.7, -r * 0.34);
      c.rotate(-0.18);
      c.beginPath();
      c.moveTo(-r * 0.26, 0);
      c.lineTo(-r * 0.08, -r * 0.36);
      c.quadraticCurveTo(r * 0.05, -r * 0.4, r * 0.2, -r * 0.3);
      c.lineTo(r * 0.34, 0);
      c.closePath();
      paint(c, '#ffd35f', palette.line, lw * 0.8);
      c.fillStyle = '#e7a13c';
      oval(c, r * 0.06, -r * 0.2, r * 0.055, r * 0.055);
      c.fill();
      c.restore();
    }

    /* state extras */
    if (state === 'startle' && !model.reduced) {
      /* startled sweat drops + frozen-in-place shake marks */
      c.fillStyle = '#9ee3f5';
      [[r * 0.2, -r * 1.48], [-r * 0.5, -r * 1.34]].forEach(([sx, sy], i) => {
        oval(c, sx + Math.sin(t * 12 + i) * r * 0.05, sy, r * 0.075, r * 0.11);
        c.fill();
      });
    }
    if (state === 'tense' && !model.reduced) {
      c.fillStyle = '#9ee3f5';
      [[r * 0.25, -r * 1.42], [r * 0.72, -r * 1.36]].forEach(([sx, sy], i) => {
        oval(c, sx + Math.sin(t * 9 + i) * r * 0.05, sy, r * 0.07, r * 0.1);
        c.fill();
      });
    }
    if (state === 'freeze' && !model.reduced) {
      /* orbiting little stars */
      for (let i = 0; i < 3; i += 1) {
        const ang = t * 3.4 + i * (TAU / 3);
        const sx = Math.cos(ang) * r * 1.05;
        const sy = -r * 1.42 + Math.sin(ang) * r * 0.22;
        drawStar(c, sx, sy, r * 0.17, '#ffe27a', palette.line, lw * 0.45);
      }
    }
    if (state === 'flee' && !model.reduced) {
      c.strokeStyle = 'rgba(255, 250, 235, 0.8)';
      c.lineWidth = lw * 0.8;
      c.lineCap = 'round';
      [[-r * 1.3, -r * 0.7], [-r * 1.45, -r * 0.42], [-r * 1.25, -r * 0.18]].forEach(([sx, sy], i) => {
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx - r * 0.32, sy + r * 0.03);
        c.stroke();
      });
    }
    if (state === 'call') {
      c.strokeStyle = '#f6a878';
      c.lineWidth = lw * 0.85;
      c.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        c.beginPath();
        c.arc(r * 0.7, -r * 0.58, r * (0.26 + i * 0.18), -0.6, 0.6);
        c.stroke();
      }
    }
    c.restore();
  }

  function drawStar(c, x, y, r, fill, stroke = null, lw = 1) {
    c.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rad = i % 2 === 0 ? r : r * 0.46;
      const ang = -Math.PI / 2 + i * Math.PI / 5;
      const px = x + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.lineJoin = 'round';
      c.stroke();
    }
  }

  /* ------------------------------------------------------------------------
     Effects, projectiles, labels
     ------------------------------------------------------------------------ */
  function drawEffects(c, effects, model) {
    effects.forEach((fx) => {
      const alpha = clamp(fx.life / fx.maxLife, 0, 1);
      const x = fx.x * model.W;
      const y = fx.y * model.H;
      c.save();
      c.globalAlpha = alpha;
      if (fx.kind === 'ring') {
        const progress = 1 - alpha;
        c.strokeStyle = fx.color || 'rgba(255, 236, 180, 0.9)';
        c.lineWidth = Math.max(2, model.minDim * 0.008 * alpha);
        c.beginPath();
        c.arc(x, y, fx.size * model.minDim * (0.2 + progress * 0.85), 0, TAU);
        c.stroke();
      } else if (fx.kind === 'heart') {
        drawHeart(c, x, y, fx.size, fx.color || '#ff8e8e', OUTLINE);
      } else if (fx.kind === 'star') {
        drawStar(c, x, y, fx.size, fx.color || '#ffe27a', OUTLINE, Math.max(1.2, fx.size * 0.12));
      } else if (fx.kind === 'spark') {
        c.fillStyle = fx.color || '#fff3c4';
        oval(c, x, y, fx.size, fx.size);
        c.fill();
      } else if (fx.kind === 'crumb') {
        c.fillStyle = fx.color || '#ffd15c';
        c.strokeStyle = 'rgba(110, 70, 30, 0.35)';
        c.lineWidth = 1;
        roundedRect(c, x - fx.size, y - fx.size, fx.size * 2, fx.size * 1.5, fx.size * 0.4);
        c.fill();
      } else if (fx.kind === 'puff') {
        c.fillStyle = 'rgba(255, 246, 225, 0.72)';
        oval(c, x, y, fx.size * (1.1 - alpha * 0.4), fx.size * (0.85 - alpha * 0.3));
        c.fill();
      } else if (fx.kind === 'drop') {
        c.fillStyle = '#b6ecff';
        c.beginPath();
        c.moveTo(x, y - fx.size);
        c.quadraticCurveTo(x + fx.size, y, x, y + fx.size * 0.8);
        c.quadraticCurveTo(x - fx.size, y, x, y - fx.size);
        c.closePath();
        c.fill();
      } else if (fx.kind === 'text') {
        const fs = Math.max(11, fx.size || 14);
        c.font = `800 ${fs}px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineWidth = Math.max(3, fs * 0.26);
        c.strokeStyle = 'rgba(51, 31, 21, 0.88)';
        c.strokeText(fx.text || '', x, y);
        c.fillStyle = fx.color || '#ffe27a';
        c.fillText(fx.text || '', x, y);
      } else if (fx.kind === 'treat') {
        c.save();
        c.translate(x, y);
        c.rotate(fx.rot || 0);
        oval(c, 0, 0, fx.size, fx.size * 0.52, 0.35);
        paint(c, '#e8a55c', OUTLINE, Math.max(1.5, fx.size * 0.18));
        c.strokeStyle = 'rgba(110, 65, 30, 0.5)';
        c.lineWidth = Math.max(1, fx.size * 0.1);
        c.beginPath();
        c.moveTo(-fx.size * 0.45, -fx.size * 0.1);
        c.lineTo(fx.size * 0.4, fx.size * 0.12);
        c.stroke();
        c.restore();
      }
      c.restore();
    });
  }

  function drawHeart(c, x, y, s, fill, stroke) {
    c.beginPath();
    c.moveTo(x, y + s * 0.85);
    c.bezierCurveTo(x - s * 1.5, y - s * 0.15, x - s * 0.7, y - s * 1.25, x, y - s * 0.38);
    c.bezierCurveTo(x + s * 0.7, y - s * 1.25, x + s * 1.5, y - s * 0.15, x, y + s * 0.85);
    c.closePath();
    paint(c, fill, stroke, Math.max(1.2, s * 0.12));
  }

  function drawProjectiles(c, projectiles, model) {
    projectiles.forEach((pj) => {
      const x = (pj.from.x + (pj.to.x - pj.from.x) * pj.t) * model.W;
      const groundY = (pj.from.y + (pj.to.y - pj.from.y) * pj.t) * model.H;
      const arc = Math.sin(clamp(pj.t, 0, 1) * Math.PI) * (pj.arc || 0.18) * model.H;
      const y = groundY - arc;
      const r = model.minDim * 0.033;
      /* ground shadow shrinks as ball rises */
      const shadowScale = 1 - Math.sin(clamp(pj.t, 0, 1) * Math.PI) * 0.55;
      c.fillStyle = `rgba(90, 50, 28, ${0.22 * shadowScale})`;
      oval(c, x, groundY + r * 0.3, r * 0.9 * shadowScale, r * 0.32 * shadowScale);
      c.fill();
      oval(c, x, y, r, r);
      paint(c, '#ffd15c', OUTLINE, Math.max(2, r * 0.16));
      c.beginPath();
      c.moveTo(x - r * 0.9, y - r * 0.05);
      c.quadraticCurveTo(x, y - r * 0.36, x + r * 0.9, y - r * 0.05);
      c.strokeStyle = '#f08354';
      c.lineWidth = Math.max(1.8, r * 0.3);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.65)';
      oval(c, x - r * 0.32, y - r * 0.42, r * 0.28, r * 0.18, -0.5);
      c.fill();
    });
  }

  function bubbleText(c, text, x, y, opts = {}) {
    const fontSize = opts.fontSize || 12;
    c.save();
    c.font = `700 ${fontSize}px ${FONT}`;
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    const padX = fontSize * 0.72;
    const h = fontSize * 1.85;
    const w = Math.max(h, c.measureText(text).width + padX * 2);
    if (opts.clampWidth) {
      const pad = 8;
      x = Math.max(pad + w / 2, Math.min(opts.clampWidth - pad - w / 2, x));
      if (opts.clampWidth < w + pad * 2) {
        x = opts.clampWidth / 2;
      }
    }
    roundedRect(c, x - w / 2, y - h / 2, w, h, h / 2);
    c.fillStyle = opts.bg || 'rgba(255, 250, 238, 0.95)';
    c.fill();
    c.strokeStyle = opts.border || OUTLINE;
    c.lineWidth = Math.max(1.6, fontSize * 0.14);
    c.stroke();
    if (opts.tail !== false) {
      c.beginPath();
      const ty = y + h / 2;
      c.moveTo(x - fontSize * 0.4, ty - 1);
      c.lineTo(x, ty + fontSize * 0.55);
      c.lineTo(x + fontSize * 0.4, ty - 1);
      c.closePath();
      c.fillStyle = opts.bg || 'rgba(255, 250, 238, 0.95)';
      c.fill();
      c.strokeStyle = opts.border || OUTLINE;
      c.lineWidth = Math.max(1.6, fontSize * 0.14);
      c.beginPath();
      c.moveTo(x - fontSize * 0.4, ty);
      c.lineTo(x, ty + fontSize * 0.55);
      c.lineTo(x + fontSize * 0.4, ty);
      c.stroke();
    }
    c.fillStyle = opts.color || OUTLINE;
    c.fillText(text, x, y + fontSize * 0.04);
    c.restore();
  }

  function catBubble(cat, model) {
    switch (cat.action) {
      case 'stalk': return '盯住了…';
      case 'ambush': return '埋伏中';
      case 'pounce': return '扑！';
      case 'hiss': return '哈——！';
      case 'resist': return '不干了！';
      case 'fear': return '吓我一跳！';
      case 'play': return '好玩！';
      case 'sniff': return '闻闻…';
      case 'eat': return '真香！';
      case 'success': return '抓到啦！';
      case 'fail': return '呜…扑空了';
      case 'carry': return cat.struggle ? '放我下来！' : '乖乖的';
      case 'alert': return '有动静？';
      default: return cat.commandLock > 0 ? '哼。' : '等指令';
    }
  }

  function mouseLabel(mouse, model) {
    const type = mouse.type;
    if (mouse.state === 'enter') return { text: '钻出来了！', bg: '#fff1c9', border: '#b58338', color: '#6b4518' };
    if (mouse.state === 'freeze') return { text: '呆住！', bg: '#dff6ff', border: '#3f7e9e', color: '#204e68' };
    if (mouse.state === 'startle') return { text: '要跑了！', bg: '#ffe0d4', border: '#b4553f', color: '#7c2f1e' };
    if (mouse.state === 'tense') return { text: '紧张！', bg: '#fff1c9', border: '#a47732', color: '#6b4a1e' };
    if (mouse.state === 'flee') return { text: mouse.hasFood ? '偷到了，跑！' : '逃窜！', bg: '#ffe6df', border: '#b45f50', color: '#7c3a2f' };
    if (mouse.state === 'counter') return { text: '反击！', bg: '#ffe0e0', border: '#a43c3c', color: '#7b2424' };
    if (mouse.state === 'call') return { text: '吱吱叫！', bg: '#fff0dc', border: '#b47e45', color: '#74471f' };
    if (mouse.state === 'forage') return { text: '偷吃中', bg: '#fff7e4', border: '#b08a5a', color: '#6d4f2e' };
    if (mouse.state === 'walk' && mouse.tension >= 45) return { text: '警觉', bg: '#fff7e4', border: '#b08a5a', color: '#6d4f2e' };
    return null;
  }

  function drawHoleAlert(c, model) {
    const alert = model.holeAlert || 0;
    if (alert <= 0) return;
    const m = model.minDim;
    const hx = PROP_LAYOUT.hole.x * model.W;
    const hy = PROP_LAYOUT.hole.y * model.H;
    const holeR = PROP_LAYOUT.hole.r * m;
    const pop = clamp(1 - alert / 1.4, 0, 1);
    const scale = 0.8 + (1 - Math.pow(1 - pop, 3)) * 0.35;
    const bob = model.reduced ? 0 : Math.sin(model.time * 9) * 2;
    c.save();
    c.globalAlpha = clamp(alert / 0.35, 0, 1);
    c.translate(hx + holeR * 1.12, hy - holeR * 1.05 + bob);
    c.scale(scale, scale);
    oval(c, 0, 0, 14, 14);
    paint(c, '#ffd15c', OUTLINE, 2.6);
    c.fillStyle = OUTLINE;
    c.font = `900 20px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('!', 0, 1);
    c.restore();
  }

  function drawLabels(c, model) {
    const { cat, mice, catR, minDim } = model;
    const fontSize = Math.max(11, Math.min(15, minDim * 0.029));
    /* cat intent bubble */
    const cx = cat.x * model.W;
    const cy = cat.y * model.H - catR * 2.55 - (cat.carried ? catR * 0.55 : 0);
    const bubbleW = Math.max(fontSize * 4.2, fontSize * (catBubble(cat, model).length * 1.05 + 1.2));
    const bx = clamp(cx + (cat.facing >= 0 ? catR * 0.3 : -catR * 0.3), bubbleW / 2 + 6, model.W - bubbleW / 2 - 6);
    const by = clamp(cy, fontSize * 2, model.H - 10);
    bubbleText(c, catBubble(cat, model), bx, by, { fontSize });
    cat.bubblePoint = { x: bx, y: by };

    /* mouse labels + always-on tension gauge */
    const placed = [];
    const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    mice.forEach((mouse) => {
      if (mouse.state === 'caught' || mouse.state === 'escaped') return;
      const mx = mouse.x * model.W;
      const my = mouse.y * model.H;
      const typeScale = mouse.type === 'bruiser' ? 1.36 : mouse.type === 'squeaker' ? 1.08 : 1;
      const mr = model.mouseBaseR * typeScale;
      const targeted = model.targetedMouseId === mouse.id;
      if (targeted) {
        /* lock brackets */
        c.save();
        c.strokeStyle = '#fff6de';
        c.lineWidth = Math.max(2.4, mr * 0.13);
        c.lineCap = 'round';
        const br = mr * 1.95;
        const cy = my - mr * 0.85;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
          c.beginPath();
          c.moveTo(mx + sx * br, cy + sy * br * 0.72);
          c.lineTo(mx + sx * br * 0.72, cy + sy * br * 0.72);
          c.lineTo(mx + sx * br * 0.72, cy + sy * br * 0.48);
          c.stroke();
        });
        c.restore();
      }
      const mfs = Math.max(10, fontSize * 0.82);
      const tensionValue = mouse.state === 'freeze' ? 100 : clamp(mouse.tension, 0, 100);
      const pct = clamp(tensionValue / 100, 0, 1);
      const gaugeText = `紧张 ${Math.round(tensionValue)}%`;
      c.save();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `800 ${mfs}px ${FONT}`;
      const gw = Math.max(mfs * 5.2, c.measureText(gaugeText).width + mfs * 1.5);
      const gh = mfs * 1.74;
      const gr = gh / 2;
      const gx = clamp(mx, gw / 2 + 4, model.W - gw / 2 - 4);
      const label = mouseLabel(mouse, model);
      let tagW = 0;
      let tagH = 0;
      if (label) {
        c.font = `700 ${mfs * 0.96}px ${FONT}`;
        tagW = Math.max(mfs * 2.8, c.measureText(label.text).width + mfs * 1.3);
        tagH = mfs * 1.66;
      }
      const blockH = gh + (label ? tagH + 3 : 0);
      let top = clamp(my - mr * 2.02 - blockH, 4, Math.max(4, model.H - blockH - 4));
      for (let guard = 0; guard < 8; guard += 1) {
        const rect = { x: gx - gw / 2 - 2, y: top - 2, w: gw + 4, h: blockH + 4 };
        const hit = placed.find((other) => overlaps(rect, other));
        if (!hit) break;
        top = Math.max(4, hit.y - blockH - 4);
      }
      let cursorY = top;
      if (label) {
        const ly = cursorY + tagH / 2;
        const lx = gx;
        roundedRect(c, lx - tagW / 2, ly - tagH / 2, tagW, tagH, tagH / 2);
        c.fillStyle = label.bg;
        c.fill();
        c.strokeStyle = label.border;
        c.lineWidth = Math.max(1.5, mfs * 0.13);
        c.stroke();
        c.fillStyle = label.color;
        c.font = `700 ${mfs * 0.96}px ${FONT}`;
        c.fillText(label.text, lx, ly + mfs * 0.04);
        cursorY += tagH + 3;
      }
      const gy = cursorY + gh / 2;
      const pctColor = mouse.state === 'freeze'
        ? '#7ed2ef'
        : mouse.state === 'startle' || mouse.state === 'flee'
          ? '#ffab85'
          : pct >= 0.7 ? '#f08c59' : pct >= 0.4 ? '#f7c04e' : '#9fe0a6';
      c.save();
      roundedRect(c, gx - gw / 2, gy - gh / 2, gw, gh, gr);
      c.fillStyle = '#fff8ea';
      c.fill();
      c.clip();
      c.fillStyle = pctColor;
      c.fillRect(gx - gw / 2, gy - gh / 2, gw * pct, gh);
      c.restore();
      roundedRect(c, gx - gw / 2, gy - gh / 2, gw, gh, gr);
      const pulse = pct >= 0.7 && mouse.state !== 'freeze' && !model.reduced ? 0.5 + Math.sin(model.time * 7) * 0.5 : 0;
      c.strokeStyle = pulse > 0.4 ? '#c9521c' : OUTLINE;
      c.lineWidth = Math.max(1.8, mfs * 0.16 + pulse * 0.5);
      c.stroke();
      c.fillStyle = '#372217';
      c.font = `800 ${mfs}px ${FONT}`;
      c.fillText(gaugeText, gx, gy + mfs * 0.04);
      c.restore();
      placed.push({ x: gx - gw / 2 - 2, y: top - 2, w: gw + 4, h: blockH + 4 });
    });
    drawHoleAlert(c, model);
  }

  function drawTargetingHints(c, model) {
    if (model.mode === 'throw' && model.pointer && model.pointer.inside) {
      const px = model.pointer.x * model.W;
      const py = model.pointer.y * model.H;
      const rad = model.minDim * 0.26;
      c.save();
      c.setLineDash([6, 6]);
      c.strokeStyle = 'rgba(255, 249, 232, 0.78)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(px, py, rad, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = 'rgba(255, 249, 232, 0.85)';
      c.font = `700 ${Math.max(11, model.minDim * 0.026)}px ${FONT}`;
      c.textAlign = 'center';
      c.fillText('丢这里', px, py - rad - 8);
      c.restore();
    }
    if (model.mode === 'pat') {
      c.save();
      const bob = model.reduced ? 0 : Math.sin(model.time * 6) * 2;
      c.font = `700 ${Math.max(11, model.minDim * 0.025)}px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      PATTABLE_IDS.forEach((pid) => {
        const prop = PROP_LAYOUT[pid];
        const x = prop.x * model.W;
        const y = prop.y * model.H - model.minDim * 0.155 + bob;
        const hovered = model.hoverProp === pid;
        c.fillStyle = hovered ? '#ffcf66' : 'rgba(255, 245, 222, 0.86)';
        c.strokeStyle = OUTLINE;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(x, y, hovered ? 13 : 10, 0, TAU);
        c.fill();
        c.stroke();
        c.fillStyle = OUTLINE;
        c.fillText('拍', x, y + 0.5);
      });
      c.restore();
    }
    if (model.mode === 'point' && model.hoverProp && PROP_LAYOUT[model.hoverProp]) {
      const prop = PROP_LAYOUT[model.hoverProp];
      const x = prop.x * model.W;
      const y = prop.y * model.H;
      const isHole = model.hoverProp === 'hole';
      c.save();
      c.strokeStyle = isHole ? '#ffe27a' : 'rgba(255, 247, 225, 0.9)';
      c.lineWidth = isHole ? 3 : 2.4;
      c.setLineDash(isHole ? [7, 5] : [5, 4]);
      c.beginPath();
      c.ellipse(
        x, y,
        model.minDim * (isHole ? 0.135 : 0.115),
        model.minDim * (isHole ? 0.085 : 0.065),
        0, 0, TAU
      );
      c.stroke();
      c.restore();
    }
  }

  /* 鼠洞悬停气泡放在最上层绘制，避免被老鼠贴纸底圈或猫挡住，并夹在画布内 */
  function drawHoleHint(c, model) {
    if (model.mode !== 'point' || model.hoverProp !== 'hole' || !PROP_LAYOUT.hole) return;
    const hole = PROP_LAYOUT.hole;
    const hx = hole.x * model.W;
    const hy = hole.y * model.H;
    bubbleText(c, '鼠洞 · 点这里埋伏', hx + model.minDim * 0.02, Math.max(model.minDim * 0.12, hy - model.minDim * 0.21), {
      fontSize: Math.max(11, Math.min(14, model.minDim * 0.026)),
      bg: '#fff3c9',
      border: '#8f6424',
      color: '#5a3b12',
      clampWidth: model.W
    });
  }

  function draw(model) {
    if (!bgCanvas || !ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (model.shake > 0 && !model.reduced) {
      ctx.translate((Math.random() - 0.5) * model.shake * 4, (Math.random() - 0.5) * model.shake * 3);
    }
    ctx.drawImage(bgCanvas, 0, 0, W, H);
    drawTargetingHints(ctx, model);

    /* 场景道具按纵深排序 → 猫 → 老鼠永远压在最上层，确保目标不会被大橘挡住 */
    const propItems = Object.keys(PROP_LAYOUT)
      .filter((pid) => pid !== 'hole')
      .map((pid) => ({ z: PROP_LAYOUT[pid].y, id: pid }))
      .sort((a, b) => a.z - b.z);
    propItems.forEach((item) => drawProp(ctx, item.id, model.props[item.id], model));
    drawCat(ctx, model.cat, model);
    const sortedMice = model.mice
      .filter((mouse) => !(mouse.state === 'caught' && mouse.fade <= 0))
      .slice()
      .sort((a, b) => a.y - b.y);
    sortedMice.forEach((mouse) => drawMouse(ctx, mouse, model));

    drawProjectiles(ctx, model.projectiles, model);
    drawEffects(ctx, model.effects, model);
    ctx.save();
    drawLabels(ctx, model);
    drawHoleHint(ctx, model);
    ctx.restore();
    ctx.restore();

    /* subtle vignette for readability of labels at edges */
    const vg = ctx.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.32, W / 2, H * 0.5, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(40, 22, 12, 0)');
    vg.addColorStop(1, 'rgba(40, 22, 12, 0.2)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  return { resize, draw };
}
