/* ==========================================================================
   TOYBOX_BLASTER.EXE — 整数像素 Canvas 2D 渲染层
   Draws the whole 368×207 arena in integer pixel coordinates. No gradients,
   no blur filters, no external images.
   ========================================================================== */

import {
  WORLD_W, WORLD_H, ENEMY_TYPES, spikeCyclePos, spikeIsActive
} from './toybox-blaster-core.js';
import { PALETTE, paintObstacle, flashSprite, drawPixelText } from './toybox-blaster-sprites.js';

const KEY_HEX = {
  o: PALETTE.o, n: PALETTE.n, c: PALETTE.c, w: PALETTE.w, y: PALETTE.y, a: PALETTE.a,
  p: PALETTE.p, d: PALETTE.d, f: PALETTE.f, q: PALETTE.q, e: PALETTE.e, x: PALETTE.x,
  u: PALETTE.u, v: PALETTE.v, h: PALETTE.h, i: PALETTE.i, j: PALETTE.j, s: PALETTE.s,
  b: PALETTE.b, t: PALETTE.t, k: PALETTE.k, l: PALETTE.l, m: PALETTE.m, g: PALETTE.g
};

function color(key, fallback = PALETTE.c) {
  return KEY_HEX[key] || key || fallback;
}

export function createRenderer(canvas, sprites) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const obstacleCache = new Map();
  const flashCache = new Map();

  function obstacleCanvas(o) {
    const key = `${o.kind}:${o.w}x${o.h}`;
    if (!obstacleCache.has(key)) obstacleCache.set(key, paintObstacle(o.kind, o.w, o.h));
    return obstacleCache.get(key);
  }

  function flashOf(source) {
    if (!flashCache.has(source)) flashCache.set(source, flashSprite(source));
    return flashCache.get(source);
  }

  function drawTerrain(t, time) {
    const x = Math.round(t.x);
    const y = Math.round(t.y);
    const w = Math.round(t.w);
    const h = Math.round(t.h);
    if (t.kind === 'boost') {
      ctx.fillStyle = 'rgba(123,224,184,0.52)';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color('j');
      for (let i = 0; i < w; i += 4) {
        ctx.fillRect(x + i, y, 1, 1);
        ctx.fillRect(x + i, y + h - 1, 1, 1);
      }
      ctx.fillStyle = color('w');
      const shift = Math.floor((time * 18) % 8);
      for (let i = 4 - shift; i < w - 3; i += 8) {
        ctx.fillRect(x + i, y + Math.floor(h / 2) - 2, 1, 4);
        ctx.fillRect(x + i + 1, y + Math.floor(h / 2) - 1, 1, 2);
      }
    } else if (t.kind === 'pad') {
      ctx.fillStyle = color('y');
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color('o');
      ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
      ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
      ctx.fillStyle = color('p');
      for (let i = 3; i < w - 3; i += 5) {
        ctx.fillRect(x + i, y + 4, 2, 2);
        ctx.fillRect(x + i + 2, y + 6, 2, 2);
        ctx.fillRect(x + i, y + 8, 2, 2);
        ctx.fillRect(x + i + 2, y + 10, 2, 2);
      }
    } else if (t.kind === 'syrup') {
      ctx.fillStyle = 'rgba(201,106,44,0.44)';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color('d');
      for (let i = 2; i < w; i += 7) {
        ctx.fillRect(x + i, y + ((i * 3) % Math.max(2, h - 2)) + 1, 3, 1);
        ctx.fillRect(x + i, y, 1, 1);
        ctx.fillRect(x + i, y + h - 1, 1, 1);
      }
      ctx.fillStyle = color('m');
      ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    } else if (t.kind === 'conveyor') {
      ctx.fillStyle = color('t');
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color('b');
      ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = color('s');
      for (let i = 4; i < w - 4; i += 8) {
        ctx.fillRect(x + i, y + 1, 4, 1);
        ctx.fillRect(x + i + 4, y + 2, 1, 2);
      }
      // belt rollers
      ctx.fillStyle = color('n');
      for (let i = 2; i < w - 1; i += 6) {
        ctx.fillRect(x + i, y + 2, 1, h - 4);
      }
      // direction chevrons
      const dx = t.dx || 0;
      const dy = t.dy || 0;
      ctx.fillStyle = color('y');
      const shift = Math.floor((time * 20) % 10);
      for (let i = 0; i < w; i += 10) {
        const px = dx ? x + ((i + shift) % Math.max(1, w - 4)) + 1 : Math.round(x + w / 2);
        const py = dy ? y + ((i + shift) % Math.max(1, h - 4)) + 1 : Math.round(y + h / 2);
        if (dx > 0) { ctx.fillRect(px, py - 1, 2, 1); ctx.fillRect(px + 2, py, 1, 2); ctx.fillRect(px, py + 2, 2, 1); }
        else if (dx < 0) { ctx.fillRect(px, py - 1, 2, 1); ctx.fillRect(px - 1, py, 1, 2); ctx.fillRect(px, py + 2, 2, 1); }
        else if (dy > 0) { ctx.fillRect(px - 1, py, 1, 2); ctx.fillRect(px, py + 2, 2, 1); ctx.fillRect(px + 2, py, 1, 2); }
        else { ctx.fillRect(px - 1, py + 2, 1, 2); ctx.fillRect(px, py - 1, 2, 1); ctx.fillRect(px + 2, py + 2, 1, 2); }
      }
    } else if (t.kind === 'spike') {
      const pos = spikeCyclePos(t, time);
      const active = spikeIsActive(t, time);
      const warning = pos > 0.55 && pos <= 0.72;
      ctx.fillStyle = active ? 'rgba(255,93,108,0.34)' : (warning ? 'rgba(255,224,102,0.28)' : 'rgba(255,143,168,0.16)');
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = active ? color('x') : (warning ? color('y') : color('e'));
      ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
      ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
      // pin rows
      ctx.fillStyle = color('o');
      const rows = Math.max(1, Math.floor(h / 10));
      const cols = Math.max(2, Math.floor(w / 8));
      const spikeH = active ? 5 : (warning ? 2 : 0);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const bx = x + 4 + c * Math.floor((w - 8) / Math.max(1, cols - 1 || 1));
          const by = y + 8 + r * 9;
          if (spikeH > 0) {
            ctx.fillStyle = color('c');
            ctx.fillRect(bx, by - spikeH, 2, spikeH);
            ctx.fillStyle = color('o');
            ctx.fillRect(bx - 1, by - spikeH - 1, 4, 1);
            ctx.fillStyle = active ? color('x') : color('y');
            ctx.fillRect(bx, by - spikeH, 2, 1);
          } else {
            ctx.fillStyle = color('e');
            ctx.fillRect(bx, by, 2, 1);
          }
        }
      }
      if (warning) {
        ctx.fillStyle = color('y');
        ctx.fillRect(x + 2, y + 2, 2, 2);
        ctx.fillRect(x + w - 4, y + 2, 2, 2);
      }
    }
  }

  function drawGumZones(g) {
    if (!Array.isArray(g.gumZones)) return;
    for (const z of g.gumZones) {
      if (z.life <= 0) continue;
      const a = Math.min(1, z.life / Math.max(0.2, z.maxLife || z.life));
      ctx.save();
      ctx.globalAlpha = 0.18 + a * 0.2;
      ctx.fillStyle = PALETTE.p;
      ctx.beginPath(); ctx.ellipse(Math.round(z.x), Math.round(z.y), Math.round(z.radius), Math.round(z.radius * 0.72), 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.55 + a * 0.3;
      ctx.strokeStyle = PALETTE.h || PALETTE.p;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(Math.round(z.x), Math.round(z.y), Math.round(z.radius), Math.round(z.radius * 0.72), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  function drawFireBombWarnings(g) {
    if (!Array.isArray(g.fireBombs)) return;
    for (const b of g.fireBombs) {
      const p = 1 - Math.max(0, b.timer) / Math.max(0.01, b.maxTimer || 0.6);
      const rr = Math.round(b.radius * (0.35 + 0.65 * p));
      ctx.fillStyle = Math.floor(g.time * 16) % 2 ? color('x') : color('y');
      for (let a = 0; a < 14; a += 1) {
        const ang = (a / 14) * Math.PI * 2 + Math.floor(g.time * 8) * 0.15;
        ctx.fillRect(Math.round(b.x + Math.cos(ang) * rr), Math.round(b.y + Math.sin(ang) * rr), 2, 2);
      }
      ctx.fillStyle = color('p');
      ctx.fillRect(Math.round(b.x - 2), Math.round(b.y - 2), 4, 4);
    }
  }

  function drawZaps(g) {
    if (!Array.isArray(g.zaps)) return;
    for (const z of g.zaps) {
      if (z.life <= 0) continue;
      const steps = 6;
      const dx = z.x2 - z.x1;
      const dy = z.y2 - z.y1;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const wob = Math.sin(t * Math.PI) * Math.sin(i * 2.7 + (z.seed || 0) * 11) * 4;
        const x = Math.round(z.x1 + dx * t + px * wob);
        const y = Math.round(z.y1 + dy * t + py * wob);
        ctx.fillStyle = z.brittle ? color('s') : color('y');
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.fillStyle = color('w');
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function drawPickups(g) {
    for (const p of g.pickups) {
      if (!p.active) continue;
      const img = sprites.pickups[p.kind];
      if (!img) continue;
      if (p.life - p.age < 2 && Math.floor(p.age * 10) % 2 === 0) continue;
      const bob = Math.round(Math.sin(g.time * 4 + p.x) * 1.4);
      ctx.fillStyle = 'rgba(59,42,42,0.20)';
      ctx.fillRect(Math.round(p.x - 4), Math.round(p.y + 4), 8, 2);
      ctx.drawImage(img, Math.round(p.x - img.width / 2), Math.round(p.y - img.height / 2 + bob));
    }
  }

  function bossBaseFrame(e, time) {
    const key = e.bossBase;
    if (!key) return null;
    const t = Math.floor(time * 9 + (e.seed || 0) * 3);
    if (key === 'spring') { const s = sprites.spring[e.bossState === 'charge' ? 'leap' : 'idle'] || sprites.spring.idle; return s[t % s.length]; }
    if (key === 'balloon') { const s = sprites.balloon[e.bossState === 'throw' ? 'shoot' : 'float'] || sprites.balloon.float; return s[t % s.length]; }
    if (key === 'slime') { const s = e.bossPhase === 3 ? sprites.slime.squash : sprites.slime.idle; return s[t % s.length]; }
    if (key === 'duck') { const s = sprites.duck[e.bossState === 'charge' ? 'charge' : (e.bossState === 'wind' ? 'wind' : 'idle')] || sprites.duck.idle; return s[t % s.length]; }
    if (key === 'block') { const s = sprites.block[e.bossState === 'throw' ? 'throw' : 'idle'] || sprites.block.idle; return s[t % s.length]; }
    if (key === 'mouse') { const s = sprites.mouse[e.bossPhase === 3 ? 'fuse' : 'run'] || sprites.mouse.run; return s[t % s.length]; }
    return null;
  }

  function critterFrame(e, time) {
    const set = sprites.critters && sprites.critters[e.type];
    if (!set) return null;
    const t = Math.floor(time * 9 + (e.seed || 0) * 3);
    let mode = 'idle';
    if (e.type === 'cannon') mode = e.state === 'wind' ? 'wind' : 'idle';
    else if (e.type === 'bouncer') mode = e.state === 'wind' ? 'wind' : 'idle';
    else if (e.type === 'laser') mode = e.state === 'wind' ? 'wind' : (e.state === 'fire' ? 'fire' : 'idle');
    else if (e.type === 'mummy') mode = e.state === 'reviving' ? 'reviving' : 'idle';
    else if (e.type === 'shielder') mode = e.state === 'cast' ? 'cast' : 'idle';
    else if (e.type === 'blinker') mode = (e.state === 'strikeWind' || e.state === 'strike') ? 'strike' : 'idle';
    else if (e.type === 'slingshot') mode = e.state === 'wind' ? 'wind' : 'idle';
    else if (e.type === 'bubblecrab') mode = e.state === 'wind' ? 'wind' : 'idle';
    else if (e.type === 'spiky') mode = e.state === 'curl' ? 'curl' : 'idle';
    else if (e.type === 'gacha') mode = e.state === 'summon' ? 'wind' : 'idle';
    const arr = set[mode] || set.idle;
    return arr[t % arr.length];
  }

  function enemyFrame(e, time) {
    const seed = e.seed || 0;
    const t = Math.floor(time * 10 + seed * 3);
    const critter = critterFrame(e, time);
    if (critter) return critter;
    if (e.type === 'spring') {
      const set = sprites.spring[e.state] || sprites.spring.idle;
      return set[t % set.length];
    }
    if (e.type === 'balloon') {
      const set = sprites.balloon[e.state] || sprites.balloon.float;
      return set[t % set.length];
    }
    if (e.type === 'slime' || e.type === 'slimelet') {
      const mini = e.type === 'slimelet';
      const set = e.state === 'squash'
        ? (mini ? sprites.slime.miniSquash : sprites.slime.squash)
        : (mini ? sprites.slime.miniIdle : sprites.slime.idle);
      return set[t % set.length];
    }
    if (e.type === 'duck') {
      const set = sprites.duck[e.state] || sprites.duck.idle;
      return set[t % set.length];
    }
    if (e.type === 'block') {
      const set = sprites.block[e.state] || sprites.block.idle;
      return set[t % set.length];
    }
    if (e.type === 'mouse') {
      const set = sprites.mouse[e.state] || sprites.mouse.run;
      return set[t % set.length];
    }
    if (e.type === 'boss') {
      const key = e.bossPhase === 3 && e.bossState === 'idle' ? 'phase3'
        : (e.bossState === 'throw' ? 'throw' : ((e.bossState === 'charge' || e.bossState === 'wind') ? 'charge' : 'idle'));
      const set = sprites.boss[key] || sprites.boss.idle;
      return set[t % set.length];
    }
    return sprites.spring.idle[0];
  }

  function drawEnemyTelegraph(e, time) {
    const def = ENEMY_TYPES[e.type];
    if (!def) return;
    if (e.type === 'duck' && e.state === 'wind') {
      const p = Math.min(1, e.timer / Math.max(0.01, def.windTime));
      ctx.fillStyle = color('x');
      const len = 12 + Math.round(p * 16);
      for (let i = 6; i < len; i += 3) {
        ctx.fillRect(Math.round(e.x + Math.cos(e.angle) * i), Math.round(e.y + Math.sin(e.angle) * i), 1, 1);
      }
    } else if (e.type === 'mouse' && e.state === 'fuse') {
      const p = Math.min(1, 1 - e.timer / Math.max(0.01, def.fuseTime));
      const r = Math.round(def.explodeRadius * (0.4 + 0.6 * p));
      ctx.fillStyle = Math.floor(time * 16) % 2 ? color('x') : color('y');
      for (let a = 0; a < 16; a += 1) {
        const ang = (a / 16) * Math.PI * 2;
        ctx.fillRect(Math.round(e.x + Math.cos(ang) * r), Math.round(e.y + Math.sin(ang) * r), 2, 2);
      }
    } else if (e.type === 'block' && e.state === 'wind') {
      ctx.fillStyle = color('y');
      const bx = Math.round(e.x - 3);
      const by = Math.round(e.y - 16);
      ctx.fillRect(bx, by, 6, 3);
      ctx.fillRect(bx + 2, by + 2, 2, 2);
    } else if (e.type === 'cannon' && e.state === 'wind') {
      const p = 1 - Math.max(0, e.timer) / Math.max(0.01, def.windTime || 0.6);
      ctx.fillStyle = Math.floor(time * 14) % 2 ? color('y') : color('x');
      ctx.fillRect(Math.round(e.x - 1), Math.round(e.y - 16), 3, 3);
      const len = 8 + Math.round(p * 18);
      for (let i = 6; i < len; i += 4) {
        ctx.fillRect(Math.round(e.x + Math.cos(e.angle) * i), Math.round(e.y + Math.sin(e.angle) * i), 2, 2);
      }
    } else if (e.type === 'bouncer' && e.state === 'wind') {
      ctx.fillStyle = color('b');
      ctx.fillRect(Math.round(e.x - 2), Math.round(e.y - e.radius - 6), 4, 2);
    } else if (e.type === 'shielder' && e.state === 'cast') {
      ctx.fillStyle = color('s');
      const rr = 10 + Math.round(Math.sin(time * 12) * 2);
      ctx.fillRect(Math.round(e.x - rr), Math.round(e.y - rr), 2, 2);
      ctx.fillRect(Math.round(e.x + rr), Math.round(e.y - rr), 2, 2);
      ctx.fillRect(Math.round(e.x - rr), Math.round(e.y + rr), 2, 2);
      ctx.fillRect(Math.round(e.x + rr), Math.round(e.y + rr), 2, 2);
    } else if (e.type === 'blinker' && (e.state === 'blinkWind' || e.state === 'strikeWind')) {
      ctx.fillStyle = Math.floor(time * 16) % 2 ? color('u') : color('w');
      const rr = Math.round(e.radius + 3 + Math.sin(time * 20) * 1.5);
      ctx.fillRect(Math.round(e.x - rr), Math.round(e.y - rr), 2, 2);
      ctx.fillRect(Math.round(e.x + rr), Math.round(e.y - rr), 2, 2);
      ctx.fillRect(Math.round(e.x - rr), Math.round(e.y + rr), 2, 2);
      ctx.fillRect(Math.round(e.x + rr), Math.round(e.y + rr), 2, 2);
    } else if (e.type === 'slingshot' && e.state === 'wind') {
      const len = 86;
      ctx.fillStyle = Math.floor(time * 14) % 2 ? color('x') : color('y');
      for (let i = 8; i < len; i += 7) {
        ctx.fillRect(Math.round(e.x + Math.cos(e.angle) * i), Math.round(e.y + Math.sin(e.angle) * i), 2, 2);
      }
    } else if (e.type === 'battery' && e.state === 'pulse') {
      const rr = Math.round(12 + Math.sin(time * 16) * 3);
      ctx.strokeStyle = color('y');
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(Math.round(e.x), Math.round(e.y), rr, 0, Math.PI * 2); ctx.stroke();
    } else if ((e.type === 'bubblecrab' || e.type === 'gacha') && e.state === 'wind') {
      ctx.fillStyle = Math.floor(time * 14) % 2 ? color('s') : color('w');
      ctx.fillRect(Math.round(e.x - 2), Math.round(e.y - e.radius - 6), 4, 3);
    } else if (e.type === 'clown' && e.state === 'explodeWind') {
      const p = 1 - Math.max(0, e.timer) / Math.max(0.01, def.explodeWind || 0.75);
      const rr = Math.round((def.explodeRadius || 32) * (0.35 + 0.65 * p));
      ctx.fillStyle = Math.floor(time * 18) % 2 ? color('x') : color('y');
      for (let a = 0; a < 14; a += 1) {
        const ang = (a / 14) * Math.PI * 2;
        ctx.fillRect(Math.round(e.x + Math.cos(ang) * rr), Math.round(e.y + Math.sin(ang) * rr), 2, 2);
      }
    } else if (e.type === 'boss' && (e.bossState === 'charge' || e.bossState === 'wind')) {
      const denom = e.bossState === 'wind' ? def.chargeWind : def.chargeTime;
      const p = e.bossState === 'wind' ? Math.min(1, 1 - e.timer / Math.max(0.01, def.chargeWind)) : 1;
      const len = 18 + Math.round(p * 80);
      ctx.fillStyle = Math.floor(time * 18) % 2 ? color('y') : color('x');
      for (let i = 12; i < len; i += 4) {
        ctx.fillRect(Math.round(e.x + Math.cos(e.angle) * i), Math.round(e.y + Math.sin(e.angle) * i), 2, 2);
      }
    }
  }

  // v8 BOSS 头顶小型归属标记：糖果金皇冠 + 阶段小点（不与大血条争夺视觉）
  function drawBossMarker(e, g, topY) {
    const bx = Math.round(e.x - 9);
    const by = Math.round(topY);
    ctx.save();
    ctx.fillStyle = 'rgba(22,12,28,0.82)';
    ctx.fillRect(bx - 2, by - 2, 22, 10);
    ctx.fillStyle = PALETTE.x;
    ctx.fillRect(bx - 2, by - 2, 22, 1);
    ctx.fillRect(bx - 2, by + 7, 22, 1);
    // 8×6 像素皇冠
    ctx.fillStyle = PALETTE.y;
    ctx.fillRect(bx, by + 1, 2, 3);
    ctx.fillRect(bx + 3, by, 2, 4);
    ctx.fillRect(bx + 6, by + 1, 2, 3);
    ctx.fillRect(bx, by + 4, 8, 2);
    ctx.fillStyle = color('x');
    ctx.fillRect(bx + 3, by + 4, 2, 1);
    // 阶段点：1/2/3 颗亮起
    const phase = Math.max(1, Math.min(3, e.bossPhase || 1));
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < phase ? (phase === 3 ? color('x') : PALETTE.y) : 'rgba(90,66,100,0.9)';
      ctx.fillRect(bx + 11 + i * 3, by + 2, 2, 4);
    }
    ctx.restore();
  }

  function drawEnemy(e, g) {
    const def = ENEMY_TYPES[e.type];
    let img = enemyFrame(e, g.time);
    let drawScale = 1;
    if (e.type === 'boss' && e.bossBase) {
      const baseImg = bossBaseFrame(e, g.time);
      if (baseImg) { img = baseImg; drawScale = e.bossBase === 'mouse' ? 3 : 2.3; }
    }
    if (!img) return;
    const flash = e.hitFlash > 0;
    const painter = flash ? flashOf(img) : img;
    const bob = e.type === 'balloon' ? Math.round(Math.sin(g.time * 3 + (e.seed || 0)) * 2) : 0;
    // ground shadow
    ctx.fillStyle = 'rgba(59,42,42,0.22)';
    const r = Math.max(4, Math.round(e.radius));
    ctx.fillRect(Math.round(e.x - r), Math.round(e.y + r - 1), r * 2, 2);
    // elite halo
    if (e.elite) {
      ctx.fillStyle = color('y');
      ctx.fillRect(Math.round(e.x - r - 2), Math.round(e.y - r - 3), 2, 2);
      ctx.fillRect(Math.round(e.x + r), Math.round(e.y - r - 3), 2, 2);
    }
    // 糖霜祭司的护盾：蓝色圆环
    if (e.shieldTimer > 0) {
      ctx.strokeStyle = color('s');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(Math.round(e.x), Math.round(e.y), Math.round(e.radius + 4), 0, Math.PI * 2);
      ctx.stroke();
    }
    // 炮台底下画一个小积木底座
    if (e.type === 'cannon') {
      ctx.fillStyle = color('o');
      ctx.fillRect(Math.round(e.x - 8), Math.round(e.y + 6), 16, 4);
      ctx.fillStyle = color('p');
      ctx.fillRect(Math.round(e.x - 7), Math.round(e.y + 7), 14, 2);
    }
    const dw = Math.round(img.width * drawScale);
    const dh = Math.round(img.height * drawScale);
    const phasing = e.type === 'clown' && e.state === 'phase';
    if (phasing) ctx.globalAlpha = 0.35 + Math.sin(g.time * 14) * 0.12;
    ctx.drawImage(painter, Math.round(e.x - dw / 2), Math.round(e.y - dh / 2 + bob), dw, dh);
    ctx.globalAlpha = 1;
    if (phasing) {
      ctx.strokeStyle = color('s'); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(Math.round(e.x), Math.round(e.y), Math.round(e.radius + 2), 0, Math.PI * 2); ctx.stroke();
    }
    if (e.type === 'spiky' && e.state === 'curl') {
      ctx.strokeStyle = color('w'); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(Math.round(e.x), Math.round(e.y), Math.round(e.radius + 3 + Math.sin(g.time * 18)), 0, Math.PI * 2); ctx.stroke();
    }
    if (e.invuln > 0 && Math.floor(e.invuln * 12) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(Math.round(e.x - r), Math.round(e.y - r), r * 2, 2);
    }
    if (e.type === 'boss') drawBossMarker(e, g, Math.round(e.y - dh / 2 + bob - 10));
    drawEnemyTelegraph(e, g.time);
    // 元素状态：中毒气泡 / 冰晶 / 冻结 / 火焰印记
    const ex = Math.round(e.x);
    const ey = Math.round(e.y);
    if (e.poisonTime > 0) {
      ctx.fillStyle = color('i');
      const ph = Math.floor(g.time * 6 + (e.seed || 0) * 3) % 3;
      ctx.fillRect(ex - r + 1, ey - r - 1 - ph, 2, 2);
      ctx.fillRect(ex + r - 3, ey + r - 2 + (ph % 2), 2, 2);
      ctx.fillRect(ex + r - 6, ey - r - 3, 1, 1);
    }
    if (e.iceStacks > 0 || e.freezeTimer > 0) {
      ctx.fillStyle = color('s');
      for (let k = 0; k < Math.min(2, e.iceStacks || 0); k += 1) ctx.fillRect(ex - 4 + k * 5, ey - r - 8, 3, 3);
    }
    if (e.freezeTimer > 0) {
      ctx.fillStyle = 'rgba(110,203,255,0.35)';
      ctx.fillRect(ex - r, ey - r, r * 2, r * 2);
      ctx.strokeStyle = color('s');
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(ex, ey, r + 3, 0, Math.PI * 2); ctx.stroke();
    }
    if (e.fireMarks > 0) {
      ctx.fillStyle = color('x');
      ctx.fillRect(ex - 3, ey - r - 7, 2, 3);
      ctx.fillStyle = color('y');
      ctx.fillRect(ex - 2, ey - r - 8, 2, 2);
      if (e.fireMarks > 1) { ctx.fillStyle = color('p'); ctx.fillRect(ex + 2, ey - r - 6, 2, 2); }
    }
    if (e.vulnTimer > 0) {
      ctx.fillStyle = color('s');
      const vx = ex;
      const vy = ey - r - 11;
      ctx.fillRect(vx - 1, vy, 3, 1);
      ctx.fillRect(vx - 2, vy + 1, 5, 1);
      ctx.fillRect(vx - 1, vy + 2, 3, 1);
      ctx.fillStyle = color('w');
      ctx.fillRect(vx, vy + 1, 1, 1);
    }
    // weak-point sparkle
    if (def.weakOffset && !e.dead) {
      const wx = Math.round(e.x + def.weakOffset.x);
      const wy = Math.round(e.y + def.weakOffset.y + bob);
      const pulse = Math.floor(g.time * 6 + (e.seed || 0) * 2) % 2;
      const size = e.type === 'boss' ? 5 : 2;
      ctx.fillStyle = color('o');
      ctx.fillRect(wx - size, wy, size * 2 + 1, 1);
      ctx.fillRect(wx, wy - size, 1, size * 2 + 1);
      ctx.fillStyle = pulse ? color('y') : color('w');
      ctx.fillRect(wx - 1, wy - 1, 3, 3);
      ctx.fillRect(wx, wy - size + 1, 1, size - 1);
      ctx.fillRect(wx, wy + 2, 1, size - 1);
    }
    // enemy health bar when damaged or elite
    if (e.hp < e.maxHp || e.elite) {
      const bw = e.type === 'boss' ? 0 : (e.type === 'block' || e.type === 'duck' ? 16 : (e.radius < 5 ? 8 : 12));
      if (bw > 0) {
        const bx = Math.round(e.x - bw / 2);
        const by = Math.round(e.y - img.height / 2 - 4);
        ctx.fillStyle = color('o');
        ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
        ctx.fillStyle = color('e');
        ctx.fillRect(bx, by, bw, 2);
        ctx.fillStyle = e.elite ? color('y') : color('x');
        ctx.fillRect(bx, by, Math.max(1, Math.round(bw * Math.max(0, e.hp / e.maxHp))), 2);
      }
    }
  }

  function drawPlayer(g) {
    const p = g.player;
    if (p.invuln > 0 && Math.floor(p.invuln * 18) % 2 === 0) return;
    const px = Math.round(p.x);
    const py = Math.round(p.y);
    // shield bubble
    if (p.shieldTimer > 0) {
      const rad = 11 + (Math.floor(g.time * 8) % 2);
      ctx.strokeStyle = color('s');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(59,42,42,0.22)';
    ctx.fillRect(px - 5, py + 7, 10, 2);
    let img;
    if (p.hurtFlash > 0) img = sprites.player.hurt;
    else if (p.reloadTimer > 0) img = sprites.player.reload[Math.floor(g.time * 16) % sprites.player.reload.length];
    else if (p.moving) img = sprites.player.run[Math.floor(p.walkClock * 8) % sprites.player.run.length];
    else img = sprites.player.idle[Math.floor(g.time * 3) % sprites.player.idle.length];
    ctx.drawImage(img, px - 8, py - 9);
    // held gun frame
    const gunSet = sprites.gunFrames[p.weaponId] || sprites.gunFrames.peashooter;
    const dir = ((p.aimAngle || 0) / (Math.PI * 2) + 1) % 1;
    const gunIdx = Math.floor(dir * 16 + 0.5) % 16;
    const gun = gunSet[gunIdx];
    const recoil = p.fireAnim > 0 ? 1.5 : 0;
    const gx = px - 12 + Math.round(Math.cos(p.aimAngle || 0) * (4 - recoil));
    const gy = py - 12 + Math.round(Math.sin(p.aimAngle || 0) * (4 - recoil));
    ctx.drawImage(gun, gx, gy);
    // reload progress pips above head
    if (p.reloadTimer > 0) {
      const total = Math.max(0.01, p.reloadTotal || 0.5);
      const ratio = 1 - p.reloadTimer / total;
      ctx.fillStyle = color('o');
      ctx.fillRect(px - 7, py - 17, 14, 4);
      ctx.fillStyle = color('y');
      ctx.fillRect(px - 6, py - 16, Math.round(12 * ratio), 2);
    }
    // 糖分过载光环
    if (g.ultBuffTimer > 0) {
      ctx.strokeStyle = Math.floor(g.time * 12) % 2 ? color('y') : color('x');
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(px, py, 12 + Math.round(Math.sin(g.time * 10) * 1.5), 0, Math.PI * 2); ctx.stroke();
    }
    // speed boost tiny sparkles
    if (p.speedBoostTimer > 0 && Math.floor(g.time * 12) % 2 === 0) {
      ctx.fillStyle = color('b');
      ctx.fillRect(px - 9, py + 5, 2, 1);
      ctx.fillRect(px + 7, py - 3, 2, 1);
    }
    drawPlayerHpBar(g, p, px, py);
  }

  // v8 主角头顶血条：无文字、固定宽度、随血量上限提高细分格子、受伤/回血反馈、闲置隐藏
  function drawPlayerHpBar(g, p, px, py) {
    const timer = p.hpBarTimer || 0;
    const flash = p.hpBarFlash || 0;
    const heal = p.hpBarHeal || 0;
    if (timer <= 0 && flash <= 0 && heal <= 0) return;
    const maxHp = Math.max(1, p.maxHp || 1);
    const ratio = Math.max(0, Math.min(1, (p.hp || 0) / maxHp));
    const alpha = timer > 0 ? Math.min(1, timer / 0.35) : 0.92;
    const W = 27;
    const H = 6;
    const jitter = flash > 0 ? (Math.floor(g.time * 60) % 2 ? 1 : -1) : 0;
    const x = Math.round(px - 14) + jitter;
    const y = Math.round(py - 26);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(22,16,32,0.82)';
    ctx.fillRect(x, y, W, H);
    ctx.fillStyle = color('o');
    ctx.fillRect(x, y, W, 1);
    ctx.fillRect(x, y + H - 1, W, 1);
    ctx.fillRect(x, y, 1, H);
    ctx.fillRect(x + W - 1, y, 1, H);
    // 槽底
    ctx.fillStyle = 'rgba(58,42,66,0.92)';
    ctx.fillRect(x + 1, y + 1, W - 2, H - 2);
    const innerW = W - 2;
    const fillW = Math.round(innerW * ratio);
    let fillCol = color('x');
    if (ratio > 0.55) fillCol = color('b');
    else if (ratio > 0.3) fillCol = color('y');
    if (heal > 0) fillCol = color('g');
    if (flash > 0.12) fillCol = color('w');
    if (fillW > 0) {
      ctx.fillStyle = fillCol;
      ctx.fillRect(x + 1, y + 1, fillW, H - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + 1, y + 1, fillW, 1);
    }
    // 分段：血量上限越高，格子越细，但总宽度固定
    const segs = Math.max(6, Math.min(20, Math.ceil(maxHp / 16)));
    ctx.fillStyle = 'rgba(22,16,32,0.76)';
    for (let i = 1; i < segs; i += 1) {
      const sx = x + 1 + Math.round((innerW * i) / segs);
      ctx.fillRect(sx, y + 1, 1, H - 2);
    }
    if (heal > 0 && ratio < 1) {
      ctx.fillStyle = 'rgba(255,243,176,0.8)';
      const pulseX = x + 1 + Math.min(innerW - 1, fillW);
      ctx.fillRect(pulseX, y + 2, 2, 2);
    }
    ctx.restore();
  }

  function drawBullets(g) {
    for (const b of g.bullets) {
      if (!b.active) continue;
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      const col = color(b.color || 'i');
      if (b.kind === 'laser') {
        ctx.strokeStyle = color('h'); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(Math.round(b.prevX), Math.round(b.prevY)); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = color('w'); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(Math.round(b.prevX), Math.round(b.prevY)); ctx.lineTo(bx, by); ctx.stroke();
        ctx.fillStyle = color('i'); ctx.fillRect(bx - 1, by - 1, 3, 3);
        continue;
      }
      if (b.kind === 'gum') {
        const br = Math.max(3, Math.round(b.radius || 5));
        ctx.fillStyle = 'rgba(255,143,168,0.42)';
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = color('o'); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = color('w'); ctx.fillRect(bx - br + 2, by - br + 2, 2, 2);
        continue;
      }
      if (b.kind === 'duck') {
        ctx.fillStyle = color('o'); ctx.fillRect(bx - 4, by - 3, 8, 6);
        ctx.fillStyle = color('y'); ctx.fillRect(bx - 3, by - 2, 5, 4);
        ctx.fillStyle = color('a'); ctx.fillRect(bx + 2, by - 1, 2, 2);
        ctx.fillStyle = color('w'); ctx.fillRect(bx - 2, by - 2, 1, 1);
        px: ctx.fillStyle = color('o'); ctx.fillRect(bx - 1, by - 1, 1, 1);
        continue;
      }
      const big = (b.radius || 1.6) > 2.2;
      const sz = big ? 3 : 2;
      ctx.fillStyle = color('o');
      ctx.fillRect(bx - sz, by - sz, sz * 2, sz * 2);
      ctx.fillStyle = col;
      ctx.fillRect(bx - sz + 1, by - sz + 1, sz * 2 - 2, sz * 2 - 2);
      ctx.fillStyle = color('w');
      ctx.fillRect(bx - sz + 1, by - sz + 1, 1, 1);
    }
    for (const bub of g.bigBubbles) {
      if (!bub.active) continue;
      const br = Math.round(bub.radius);
      const bx = Math.round(bub.x);
      const by = Math.round(bub.y);
      ctx.fillStyle = 'rgba(200,240,255,0.36)';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = color('b');
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = color('w');
      ctx.fillRect(bx - br + 3, by - br + 2, 2, 2);
    }
    for (const b of g.enemyBullets) {
      if (!b.active) continue;
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      if (b.kind === 'block') {
        ctx.fillStyle = color('o'); ctx.fillRect(bx - 4, by - 4, 8, 8);
        ctx.fillStyle = color('b'); ctx.fillRect(bx - 3, by - 3, 6, 6);
        ctx.fillStyle = color('s'); ctx.fillRect(bx - 3, by - 3, 4, 2);
      } else if (b.kind === 'lob') {
        // 积木炮台抛射的越障糖弹：橙红大颗，带拖尾
        ctx.fillStyle = color('o'); ctx.fillRect(bx - 4, by - 4, 8, 8);
        ctx.fillStyle = color('x'); ctx.fillRect(bx - 3, by - 3, 6, 6);
        ctx.fillStyle = color('y'); ctx.fillRect(bx - 2, by - 2, 2, 2);
        ctx.fillStyle = color('w'); ctx.fillRect(bx - 1, by - 1, 1, 1);
      } else if (b.kind === 'bounce') {
        ctx.fillStyle = color('o'); ctx.fillRect(bx - 3, by - 3, 6, 6);
        ctx.fillStyle = color('b'); ctx.fillRect(bx - 2, by - 2, 4, 4);
        ctx.fillStyle = color('w'); ctx.fillRect(bx - 2, by - 2, 2, 2);
        ctx.fillStyle = color('y'); ctx.fillRect(bx + 1, by + 1, 1, 1);
      } else if (b.kind === 'bubble') {
        const br = Math.max(4, Math.round(b.radius || 8));
        ctx.fillStyle = 'rgba(110,203,255,0.28)';
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = color('s'); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = color('w'); ctx.fillRect(bx - br + 3, by - br + 2, 2, 2);
      } else if (b.kind === 'ring') {
        ctx.fillStyle = color('o'); ctx.fillRect(bx - 3, by - 3, 6, 6);
        ctx.fillStyle = color('u'); ctx.fillRect(bx - 2, by - 2, 4, 4);
        ctx.fillStyle = color('w'); ctx.fillRect(bx - 1, by - 1, 1, 1);
      } else {
        ctx.fillStyle = color('o'); ctx.fillRect(bx - 3, by - 3, 6, 6);
        ctx.fillStyle = color('p'); ctx.fillRect(bx - 2, by - 2, 4, 4);
        ctx.fillStyle = color('y'); ctx.fillRect(bx - 1, by - 2, 1, 2);
      }
    }
  }

  function drawParticles(g) {
    for (const p of g.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = color(p.color || 'w');
      const s = Math.max(1, Math.round(p.size || 2));
      ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
    }
    ctx.globalAlpha = 1;
    for (const r of g.rings) {
      const a = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = a;
      ctx.strokeStyle = color(r.color || 'w');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(r.x), Math.round(r.y), Math.max(1, r.radius), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawDamageTexts(g) {
    for (const d of g.damageTexts) {
      if (!d.active) continue;
      const a = Math.max(0, d.life / d.maxLife);
      const bounce = Math.round(Math.sin((1 - a) * Math.PI) * 5);
      ctx.globalAlpha = Math.min(1, a * 1.6);
      const scale = d.scale || 1;
      const w = String(d.text).length * 6 * scale;
      drawPixelText(ctx, String(d.text), Math.round(d.x - w / 2), Math.round(d.y - 8 - bounce), {
        scale, color: d.color || PALETTE.c, outline: PALETTE.o, outlineWidth: 1
      });
    }
    ctx.globalAlpha = 1;
  }

  function drawLowHp(g) {
    const p = g.player;
    if (p.hp <= 0 || p.hp / p.maxHp >= 0.3) return;
    const pulse = g.reducedMotion ? 0.16 : 0.12 + 0.09 * Math.abs(Math.sin(g.time * 4.2));
    ctx.fillStyle = `rgba(255,60,84,${pulse.toFixed(3)})`;
    // 屏幕空间暗角：覆盖当前画布 backing store，而不是整张世界地图
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const edge = 6 * ((g.camera && g.camera.scale) || 1);
    ctx.fillRect(0, 0, w, edge);
    ctx.fillRect(0, h - edge, w, edge);
    ctx.fillRect(0, edge, edge, h - edge * 2);
    ctx.fillRect(w - edge, edge, edge, h - edge * 2);
  }

  // v7 触屏自动锁敌准星：屏幕内锁定目标的像素切角框 + 中心点，不锁屏外/障碍后
  function drawAutoAim(g) {
    const aa = g.autoAim;
    if (g.inputMode !== 'touch' || !aa || !aa.active) return;
    const x = Math.round(aa.x);
    const y = Math.round(aa.y);
    const r = Math.max(9, Math.round((aa.radius || 7) + 4));
    const len = 4;
    const main = color('y');
    const accent = color('s');
    ctx.fillStyle = color('o');
    // 外描边
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      ctx.fillRect(x - r + dx, y - r + dy, len, 2);
      ctx.fillRect(x + r - len + dx, y - r + dy, len, 2);
      ctx.fillRect(x - r + dx, y + r - 2 + dy, len, 2);
      ctx.fillRect(x + r - len + dx, y + r - 2 + dy, len, 2);
    }
    ctx.fillStyle = main;
    ctx.fillRect(x - r, y - r, len, 2);
    ctx.fillRect(x + r - len, y - r, len, 2);
    ctx.fillRect(x - r, y + r - 2, len, 2);
    ctx.fillRect(x + r - len, y + r - 2, len, 2);
    ctx.fillStyle = accent;
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }

  function drawCrosshair(g) {
    if (g.inputMode !== 'mouse' || !g.mouse.active) return;
    const x = Math.round(g.mouse.x);
    const y = Math.round(g.mouse.y);
    ctx.fillStyle = color('o');
    ctx.fillRect(x - 5, y, 11, 1);
    ctx.fillRect(x, y - 5, 1, 11);
    ctx.fillStyle = color('y');
    ctx.fillRect(x - 3, y - 1, 2, 2);
    ctx.fillRect(x + 2, y - 1, 2, 2);
    ctx.fillRect(x - 1, y - 3, 2, 2);
    ctx.fillRect(x - 1, y + 2, 2, 2);
  }

  function drawPortal(g) {
    const pt = g.portal;
    if (!pt) return;
    const x = Math.round(pt.x);
    const y = Math.round(pt.y);
    const active = Boolean(pt.active);
    const r = Math.round(pt.radius || 13);
    // 底座阴影与像素圆环
    ctx.fillStyle = 'rgba(59,42,42,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, r + 2, Math.round(r * 0.55), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = active ? color('s') : color('u');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = active ? color('b') : color('v');
    ctx.beginPath();
    ctx.arc(x, y, r - 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = active ? color('w') : color('n');
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, r - 7), 0, Math.PI * 2);
    ctx.fill();
    // 旋转糖粒
    const dots = active ? 10 : 6;
    const spin = g.time * (active ? 3.2 : 0.9);
    for (let i = 0; i < dots; i += 1) {
      const a = spin + (i / dots) * Math.PI * 2;
      const rr = r - 1.5 + (i % 2) * 1.5;
      ctx.fillStyle = active ? (i % 2 ? color('y') : color('w')) : color('u');
      ctx.fillRect(Math.round(x + Math.cos(a) * rr) - 1, Math.round(y + Math.sin(a) * rr * 0.85) - 1, 2, 2);
    }
    if (active) {
      // 向上飘的星光和提示箭头
      for (let i = 0; i < 3; i += 1) {
        const yy = y - 10 - i * 5 - Math.round((g.time * 14 + i * 4) % 8);
        ctx.fillStyle = i % 2 ? color('y') : color('w');
        ctx.fillRect(x - 1, yy, 2, 2);
      }
      ctx.fillStyle = color('y');
      ctx.fillRect(x - 1, y - r - 7, 2, 4);
      ctx.fillRect(x - 3, y - r - 5, 2, 2);
      ctx.fillRect(x + 2, y - r - 5, 2, 2);
    }
  }

  function drawLaserBeams(g) {
    for (const e of g.enemies) {
      if (e.dead || e.type !== 'laser') continue;
      if (e.state !== 'wind' && e.state !== 'fire') continue;
      const def = ENEMY_TYPES.laser;
      const len = def ? def.beamLength : 270;
      const x1 = Math.round(e.x);
      const y1 = Math.round(e.y);
      const x2 = x1 + Math.cos(e.beamAngle || 0) * len;
      const y2 = y1 + Math.sin(e.beamAngle || 0) * len;
      if (e.state === 'wind') {
        // 预警线：红色虚线，闪烁随蓄力加快
        const speed = 8 + Math.floor(e.timer * 30);
        ctx.fillStyle = Math.floor(g.time * speed) % 2 ? color('x') : color('y');
        for (let i = 8; i < len; i += 8) {
          ctx.fillRect(Math.round(x1 + Math.cos(e.beamAngle || 0) * i), Math.round(y1 + Math.sin(e.beamAngle || 0) * i), 2, 2);
        }
      } else {
        ctx.strokeStyle = color('b');
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = color('w');
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
  }

  function drawUltFx(g, cam) {
    if (g.ultFreeze > 0) {
      ctx.fillStyle = 'rgba(110,203,255,0.14)';
      ctx.fillRect(0, 0, g.worldW || WORLD_W, g.worldH || WORLD_H);
      const tx = Math.round(cam.x + (cam.w - 60) / 2);
      drawPixelText(ctx, 'TIME STOP', tx, Math.round(cam.y + 18), { scale: 1, color: PALETTE.s, outline: PALETTE.o });
    }
    if (g.ultWhale && g.ultWhale.active) {
      const w = g.ultWhale;
      const wy = Math.round(w.waveY || w.y);
      // 全屏海浪：从下往上的整幅水体（像素风分层平涂，不使用渐变）；横向覆盖当前镜头视口
      const vx0 = Math.round(cam.x);
      const vw = Math.round(cam.w);
      const waveTop = Math.max(0, wy - 26);
      ctx.fillStyle = 'rgba(59,120,200,0.34)';
      const worldH = g.worldH || WORLD_H;
      ctx.fillRect(vx0, waveTop, vw, Math.max(0, worldH - waveTop));
      ctx.fillStyle = 'rgba(110,203,255,0.24)';
      ctx.fillRect(vx0, waveTop, vw, Math.max(0, Math.floor((worldH - waveTop) * 0.45)));
      ctx.fillStyle = 'rgba(180,235,255,0.18)';
      ctx.fillRect(vx0, waveTop, vw, 18);
      ctx.fillStyle = 'rgba(232,250,255,0.85)';
      for (let x = vx0; x < vx0 + vw; x += 16) {
        const wob = Math.round(Math.sin((x + g.time * 160) * 0.08) * 3);
        ctx.fillRect(x, wy - 16 + wob, 12, 3);
        ctx.fillStyle = 'rgba(110,203,255,0.75)';
        ctx.fillRect(x + 4, wy - 10 - wob, 8, 2);
        ctx.fillStyle = 'rgba(232,250,255,0.85)';
      }
      // 大肥鲸从下方往上方游动（横向展开的大体型）；移动端以当前镜头中心为舞台中心
      const cx = Math.round(cam.x + cam.w / 2);
      const cy = Math.round(wy);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = color('o');
      ctx.beginPath(); ctx.ellipse(0, 0, 84, 32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color('b');
      ctx.beginPath(); ctx.ellipse(0, 0, 79, 27, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color('t');
      ctx.beginPath(); ctx.ellipse(-24, 8, 42, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color('w');
      ctx.beginPath(); ctx.arc(-30, -8, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color('o');
      ctx.beginPath(); ctx.arc(-30, -8, 4, 0, Math.PI * 2); ctx.fill();
      // 尾鳍
      ctx.fillStyle = color('b');
      ctx.beginPath(); ctx.moveTo(74, 0); ctx.lineTo(104, -18); ctx.lineTo(98, 0); ctx.lineTo(104, 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = color('s');
      ctx.fillRect(-56, 12, 74, 3);
      ctx.fillStyle = color('w');
      for (let i = 0; i < 4; i += 1) ctx.fillRect(-40 + i * 16, -20 - (i % 2) * 4, 3, 3);
      ctx.restore();
    }
    if (g.ultWeakTimer > 0) {
      const tx = Math.round(cam.x + (cam.w - 24) / 2);
      drawPixelText(ctx, 'WEAK', tx, Math.round(cam.y + 22), { scale: 1, color: PALETTE.x, outline: PALETTE.o });
    }
  }

  function draw(g) {
    const worldW = g.worldW || WORLD_W;
    const worldH = g.worldH || WORLD_H;
    const camRaw = g.camera || { x: 0, y: 0, w: worldW, h: worldH, scale: 1 };
    const scale = camRaw.scale || 1;
    const cam = {
      x: Math.max(0, Math.min(Math.max(0, worldW - camRaw.w), camRaw.x || 0)),
      y: Math.max(0, Math.min(Math.max(0, worldH - camRaw.h), camRaw.y || 0)),
      w: camRaw.w || worldW,
      h: camRaw.h || worldH,
      scale
    };
    const cw = Math.max(1, Math.round(cam.w * scale));
    const ch = Math.max(1, Math.round(cam.h * scale));
    if (ctx.canvas.width !== cw || ctx.canvas.height !== ch) { ctx.canvas.width = cw; ctx.canvas.height = ch; }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = PALETTE.k;
    ctx.fillRect(0, 0, cw, ch);

    // screen shake: tiny integer offset（世界像素 -> backing store 整数像素，保持像素对齐）
    let sx = 0;
    let sy = 0;
    if (g.shake > 0 && g.shakeEnabled !== false) {
      const amp = Math.min(5, g.shake);
      const t = Math.floor(g.time * 60);
      sx = Math.round(Math.sin(t * 2.7) * amp);
      sy = Math.round(Math.cos(t * 3.1) * amp);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cw, ch);
    ctx.clip();
    // 相机偏移取整到 backing store 整数像素，避免移动时像素抖动/糊边；所有实体仍用世界坐标绘制
    const offX = Math.round(-cam.x * scale + sx * scale);
    const offY = Math.round(-cam.y * scale + sy * scale);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);

    ctx.drawImage((g.arenaTall && sprites.backgroundTall) ? sprites.backgroundTall : sprites.background, 0, 0);
    for (const t of g.arena.terrains) drawTerrain(t, g.time);
    for (const o of g.arena.obstacles) {
      ctx.drawImage(obstacleCanvas(o), Math.round(o.x), Math.round(o.y));
    }
    drawPortal(g);
    drawGumZones(g);
    drawFireBombWarnings(g);
    drawPickups(g);

    // actors sorted by baseline y
    const actors = g.enemies.filter((e) => !e.dead).slice();
    actors.push({ isPlayer: true, y: g.player.y });
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) {
      if (a.isPlayer) drawPlayer(g);
      else drawEnemy(a, g);
    }

    drawLaserBeams(g);
    drawBullets(g);
    drawZaps(g);
    drawParticles(g);
    drawDamageTexts(g);
    drawUltFx(g, cam);
    drawCrosshair(g);
    drawAutoAim(g);
    ctx.restore();

    // 低血量暗角固定在屏幕空间（覆盖画布边缘，不随地图移动）
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawLowHp(g);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    // wave banner inside current viewport（世界坐标已忽略，按可见视口居中）
    if (g.banner && g.banner.life > 0) {
      const b = g.banner;
      const a = Math.min(1, b.life / 0.35);
      ctx.globalAlpha = a;
      const text = b.text;
      const bannerScale = cam.w < 220 ? 1 : 2;
      const tw = text.length * 6 * bannerScale - bannerScale;
      const bx = Math.round((cam.w - tw) / 2);
      const by = Math.round(cam.h * (bannerScale === 1 ? 0.28 : 0.32));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.fillStyle = 'rgba(18,24,38,0.72)';
      ctx.fillRect(Math.round(bx - 10), by - 8, Math.round(tw + 20), b.sub ? 38 : 26);
      drawPixelText(ctx, text, bx, by, { scale: bannerScale, color: b.color || PALETTE.y, outline: PALETTE.o, outlineWidth: 1 });
      if (b.sub) {
        const sw = b.sub.length * 6 - 1;
        drawPixelText(ctx, b.sub, Math.round((cam.w - sw) / 2), by + 16, { scale: 1, color: PALETTE.c, outline: PALETTE.o });
      }
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw };
}

export default { createRenderer };