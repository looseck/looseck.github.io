/* --------------------------------------------------------------------------
   Cabinet: 今天你是什么电子垃圾 (E_WASTE_ID.EXE)
   A daily-once identity draw: the day's local date deterministically picks
   one of ten cyber-trash personas; one reroll per day is stored locally.
   Three card skins (工牌 / 通缉令 / 机密档案卡) render live on a 900x1200
   canvas and export as PNG. Nothing is uploaded.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON } from '../../../shared/storage.js';
import { bindSegmented, createTimers, pulseStatus, randomInt, prefersReducedMotion, copyText } from './util.js';

export const id = 'e-waste-id';

const STORE_KEY = 'mod-rng-ewaste-v1';

export const TEMPLATES = Object.freeze([
  Object.freeze({ id: 'badge', label: '工牌' }),
  Object.freeze({ id: 'wanted', label: '通缉令' }),
  Object.freeze({ id: 'dossier', label: '机密档案' })
]);

export const IDENTITIES = Object.freeze([
  {
    id: 'salted-fish', name: '电子咸鱼', code: 'E-SALT-01', level: 'Lv.3 · 休眠级', color: '#64e7ff',
    verdict: '不是躺平，是节能待机。',
    symptom: '电量只剩 20%，也能维持一整天礼貌微笑。',
    do: '准时下班、靠窗晒太阳、假装没看见群消息',
    dont: '临时加班、周一早会、突然的“在吗”',
    role: '气氛稳定器 / 反内卷观察员',
    hidden: '咸鱼翻身仍是咸鱼，但会溅起水花。'
  },
  {
    id: 'stale-cache', name: '过期缓存', code: 'E-CACHE-99', level: 'Lv.4 · 延迟级', color: '#ffcf7a',
    verdict: '人已到岗，灵魂还在加载中。',
    symptom: '听到需求先点头，三秒后才开始理解。',
    do: '重启、喝茶、把待办按颜色分类',
    dont: '连续会议、即时回复、多线程切换',
    role: '流程缓冲带 / 临时记忆体',
    hidden: '清一下缓存，可能会突然变快。'
  },
  {
    id: 'ancient-api', name: '上古接口', code: 'E-LEGACY-88', level: 'Lv.5 · 兼容级', color: '#c58bff',
    verdict: '能跑就别动，动了就全员围观。',
    symptom: '说话爱带“以前我们都是这么做的”。',
    do: '写文档、画流程图、给新人讲古',
    dont: '重构、升级、改字段名',
    role: '活体文献 / 系统活化石',
    hidden: '表面是老接口，其实掌握了全库暗号。'
  },
  {
    id: 'cyber-hamster', name: '赛博仓鼠', code: 'E-HAM-07', level: 'Lv.2 · 囤积级', color: '#ffb35c',
    verdict: '收藏夹满了，安全感也满了。',
    symptom: '看到“干货”先收藏，然后让它吃灰。',
    do: '整理资料、建文件夹、囤课程',
    dont: '清理收藏、删除旧文件、断舍离',
    role: '资料囤积官 / 链接收藏家',
    hidden: '硬盘里藏着 32 个“以后一定看”的教程。'
  },
  {
    id: 'cpu-burner', name: 'CPU 干烧怪', code: 'E-BURN-100', level: 'Lv.5 · 过热级', color: '#ff7d8e',
    verdict: '表面风平浪静，内核已经 98°C。',
    symptom: '一边说没事，一边把鼠标点出火星。',
    do: '深呼吸、离开工位、喝口冰水',
    dont: '同时打开 40 个标签页、硬扛需求',
    role: '高负载引擎 / 临时救火队',
    hidden: '只要散热到位，爆发力其实很惊人。'
  },
  {
    id: 'memory-leak', name: '内存泄漏体', code: 'E-LEAK-64', level: 'Lv.4 · 膨胀级', color: '#7dffd4',
    verdict: '事情都记得，就是不记得放下。',
    symptom: '下班后还在脑内重播三年前的尴尬场面。',
    do: '写日记、关机、和朋友吐槽',
    dont: '深夜复盘、反复琢磨、翻旧聊天记录',
    role: '细节记忆库 / 情绪收集器',
    hidden: '定期释放一下，运行速度立刻回血。'
  },
  {
    id: 'bt-dropout', name: '蓝牙掉线兽', code: 'E-BT-OFF', level: 'Lv.3 · 断连级', color: '#64e7ff',
    verdict: '信号时有时无，主打一个随缘在线。',
    symptom: '群里聊得火热时消失，散场后才回来。',
    do: '独处、戴耳机、慢热社交',
    dont: '临时团建、连续社交、突然点名',
    role: '低频联络员 / 安静观察者',
    hidden: '一旦连上，会比想象中更稳定。'
  },
  {
    id: 'ghost-404', name: '404 游魂', code: 'E-404-00', level: 'Lv.3 · 隐身级', color: '#b08cff',
    verdict: '找不到人，但工位上的杯子还在。',
    symptom: '经常在去倒水的路上完成一次短暂失踪。',
    do: '发呆、散步、带薪思考人生',
    dont: '定位打卡、突然拉群、连名带姓叫人',
    role: '工位幽灵 / 灵感采集者',
    hidden: '真正需要的时候，会从某个角落冒出来。'
  },
  {
    id: 'loose-plug', name: '充电口松动侠', code: 'E-PLUG-50', level: 'Lv.2 · 接触级', color: '#ffcf7a',
    verdict: '不是没电，只是需要换个姿势充电。',
    symptom: '别人一句夸奖就能续命，一句否定立刻断电。',
    do: '被肯定、吃甜食、和猫待一会儿',
    dont: '冷处理、已读不回、临时改需求',
    role: '情绪充电桩 / 夸夸敏感体',
    hidden: '找到对的角度，其实能稳稳充到 100%。'
  },
  {
    id: 'ssd-shy', name: '固态硬盘社恐', code: 'E-SSD-01', level: 'Lv.4 · 只读级', color: '#7dffd4',
    verdict: '容量很大，但只对熟人开放读写。',
    symptom: '线上社牛，线下遇到同事先看手机。',
    do: '文字沟通、小范围聚会、提前发议程',
    dont: '即兴发言、电梯闲聊、当众自我介绍',
    role: '内向型高速盘 / 小团体话痨',
    hidden: '熟了以后，话密度能瞬间拉满。'
  }
]);

function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashString(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function identityIndexForDate(dateKey) {
  return hashString(`looseck-ewaste-${dateKey}`) % IDENTITIES.length;
}

export function pickNextIdentityIndex(currentIndex, roll = randomInt(IDENTITIES.length - 1)) {
  const safeRoll = Math.abs(Math.floor(Number(roll) || 0)) % (IDENTITIES.length - 1);
  return safeRoll >= currentIndex ? safeRoll + 1 : safeRoll;
}

function loadDailyState() {
  const today = localDateKey();
  const raw = readJSON(STORE_KEY, null);
  if (!raw || typeof raw !== 'object' || raw.date !== today) {
    return { date: today, index: identityIndexForDate(today), rerolled: false };
  }
  const validIndex = Number.isInteger(raw.index) && raw.index >= 0 && raw.index < IDENTITIES.length;
  return {
    date: today,
    index: validIndex ? raw.index : identityIndexForDate(today),
    rerolled: raw.rerolled === true
  };
}

function roundRectPath(ctx, x, y, w, h, r) {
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

function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const chars = Array.from(String(text ?? ''));
  const lines = [];
  let line = '';
  for (let i = 0; i < chars.length; i += 1) {
    const test = line + chars[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      if (lines.length === maxLines - 1) {
        let rest = line + chars.slice(i).join('');
        while (rest && ctx.measureText(`${rest}…`).width > maxWidth) rest = rest.slice(0, -1);
        lines.push(`${rest}…`);
        return lines;
      }
      lines.push(line);
      line = chars[i];
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function drawParagraph(ctx, text, x, y, maxWidth, lineHeight, maxLines, color) {
  ctx.fillStyle = color;
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return lines.length;
}

function fitFont(ctx, text, maxWidth, start, min, weight, family) {
  let size = start;
  while (size > min) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

const SANS = '"Microsoft YaHei", "PingFang SC", sans-serif';
const MONO = '"Cascadia Code", Consolas, monospace';

function drawFish(ctx, cx, cy, scale, color, fill = 'rgba(255,255,255,0.04)') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(-62, 2);
  ctx.bezierCurveTo(-46, -32, -12, -42, 16, -24);
  ctx.bezierCurveTo(28, -32, 44, -38, 62, -42);
  ctx.bezierCurveTo(58, -26, 52, -13, 42, -2);
  ctx.bezierCurveTo(52, 10, 58, 23, 62, 40);
  ctx.bezierCurveTo(43, 35, 28, 28, 16, 20);
  ctx.bezierCurveTo(-12, 38, -46, 32, -62, 2);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-32, -7, 6, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-8, -36);
  ctx.quadraticCurveTo(-4, -56, 4, -64);
  ctx.moveTo(10, -34);
  ctx.quadraticCurveTo(15, -48, 20, -54);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawBarcode(ctx, x, y, width, height, color) {
  ctx.save();
  ctx.fillStyle = color;
  let cursor = x;
  let seed = 7;
  while (cursor < x + width) {
    seed = (seed * 37 + 11) % 97;
    const bar = 2 + (seed % 4);
    if (cursor + bar > x + width) break;
    ctx.fillRect(cursor, y, bar, height);
    cursor += bar + 3 + (seed % 3);
  }
  ctx.restore();
}

function drawHeader(ctx, data, kicker, accent) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = `700 22px ${MONO}`;
  ctx.fillText(kicker, 74, 96);
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.font = `600 18px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(data.code, 826, 96);
  ctx.textAlign = 'left';
}

function drawBadge(ctx, identity, dateKey) {
  const accent = identity.color;
  const bg = ctx.createLinearGradient(0, 0, 900, 1200);
  bg.addColorStop(0, '#081123');
  bg.addColorStop(0.58, '#11142b');
  bg.addColorStop(1, '#0b1b25');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 900, 1200);

  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 1200; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(900, y); ctx.stroke();
  }

  // Lanyard slot
  roundRectPath(ctx, 382, 56, 136, 28, 14);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Badge body
  roundRectPath(ctx, 66, 132, 768, 1002, 40);
  ctx.fillStyle = 'rgba(9,16,32,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent stripe
  ctx.save();
  roundRectPath(ctx, 66, 132, 768, 1002, 40);
  ctx.clip();
  const stripe = ctx.createLinearGradient(66, 0, 834, 0);
  stripe.addColorStop(0, accent);
  stripe.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = stripe;
  ctx.fillRect(66, 132, 768, 10);
  ctx.restore();

  drawHeader(ctx, identity, 'LOOSECK // E-WASTE BADGE', accent);

  // Portrait medallion
  ctx.beginPath();
  ctx.arc(450, 360, 122, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();
  drawFish(ctx, 450, 366, 1.32, accent);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `600 22px ${MONO}`;
  ctx.fillText(`NO.${identity.code} · ${dateKey}`, 450, 530);

  fitFont(ctx, identity.name, 704, 108, 62, '800', SANS);
  ctx.fillStyle = '#f6fbff';
  ctx.fillText(identity.name, 450, 654);

  // Level pill
  const levelText = `${identity.level} · ${identity.role}`;
  ctx.font = `700 26px ${SANS}`;
  const pillW = Math.min(700, ctx.measureText(levelText).width + 64);
  roundRectPath(ctx, 450 - pillW / 2, 694, pillW, 58, 29);
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillText(levelText, 450, 732);

  // Verdict quote
  ctx.fillStyle = '#f6fbff';
  ctx.font = `800 36px ${SANS}`;
  wrapLines(ctx, identity.verdict, 660, 2).forEach((line, i) => ctx.fillText(line, 450, 824 + i * 52));

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.moveTo(120, 918); ctx.lineTo(780, 918); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `700 20px ${MONO}`;
  ctx.fillText('适配工种', 120, 962);
  ctx.fillStyle = '#d5e2ef';
  ctx.font = `600 26px ${SANS}`;
  ctx.fillText(identity.role, 120, 1000);

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `700 20px ${MONO}`;
  ctx.fillText('隐藏属性', 120, 1052);
  ctx.fillStyle = accent;
  ctx.font = `600 25px ${SANS}`;
  wrapLines(ctx, identity.hidden, 630, 1).forEach((line) => ctx.fillText(line, 120, 1088));

  drawBarcode(ctx, 540, 1074, 240, 30, 'rgba(255,255,255,0.55)');
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = `500 16px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText('LOOSECK.GITHUB.IO', 780, 1122);
  ctx.textAlign = 'left';
}

function drawWanted(ctx, identity, dateKey) {
  const accent = identity.color;
  const bg = ctx.createLinearGradient(0, 0, 900, 1200);
  bg.addColorStop(0, '#150c12');
  bg.addColorStop(0.55, '#251317');
  bg.addColorStop(1, '#120d18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 900, 1200);

  // Paper texture lines
  ctx.strokeStyle = 'rgba(255, 214, 174, 0.05)';
  ctx.lineWidth = 1;
  for (let y = 30; y < 1200; y += 22) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(900, y); ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 214, 174, 0.55)';
  ctx.lineWidth = 6;
  roundRectPath(ctx, 36, 36, 828, 1128, 22);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 214, 174, 0.24)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 56, 56, 788, 1088, 14);
  ctx.stroke();

  drawHeader(ctx, identity, 'WANTED // CYBER TRASH NOTICE', '#ff9d7e');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe0b8';
  ctx.font = `900 132px "Georgia", "Times New Roman", serif`;
  ctx.fillText('WANTED', 450, 248);
  ctx.fillStyle = 'rgba(255, 214, 174, 0.65)';
  ctx.font = `700 26px ${SANS}`;
  ctx.fillText('赛 博 通 缉 令', 450, 294);

  // Portrait frame
  roundRectPath(ctx, 230, 340, 440, 300, 18);
  ctx.fillStyle = 'rgba(255, 224, 184, 0.05)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 174, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();
  drawFish(ctx, 450, 494, 1.8, accent);

  ctx.fillStyle = 'rgba(255, 224, 184, 0.55)';
  ctx.font = `600 20px ${MONO}`;
  ctx.fillText(`FILE NO.${identity.code}`, 450, 684);

  fitFont(ctx, identity.name, 720, 96, 56, '900', SANS);
  ctx.fillStyle = '#fff3e2';
  ctx.fillText(identity.name, 450, 796);

  // Crime
  ctx.fillStyle = '#ff9d7e';
  ctx.font = `800 26px ${SANS}`;
  ctx.fillText('通 缉 罪 名', 450, 852);
  ctx.fillStyle = '#fff3e2';
  ctx.font = `800 34px ${SANS}`;
  wrapLines(ctx, identity.verdict, 680, 2).forEach((line, i) => ctx.fillText(line, 450, 902 + i * 46));

  // Reward box
  roundRectPath(ctx, 120, 1000, 660, 82, 14);
  ctx.fillStyle = 'rgba(255, 157, 126, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 157, 126, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffcf7a';
  ctx.font = `800 26px ${SANS}`;
  ctx.fillText('悬赏：一杯奶茶 + 3 分钟带薪摸鱼', 450, 1052);

  ctx.fillStyle = 'rgba(255, 224, 184, 0.55)';
  ctx.font = `600 19px ${MONO}`;
  ctx.fillText(`ISSUED ${dateKey} · LOOSECK`, 450, 1120);

  // Diagonal stamp
  ctx.save();
  ctx.translate(724, 376);
  ctx.rotate(-0.2);
  ctx.strokeStyle = 'rgba(255, 94, 108, 0.85)';
  ctx.lineWidth = 4;
  roundRectPath(ctx, -86, -28, 172, 56, 10);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 94, 108, 0.9)';
  ctx.font = `800 24px ${SANS}`;
  ctx.fillText('在逃电子垃圾', 0, 8);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawDossier(ctx, identity, dateKey) {
  const accent = identity.color;
  const bg = ctx.createLinearGradient(0, 0, 900, 1200);
  bg.addColorStop(0, '#061214');
  bg.addColorStop(0.55, '#0b1a20');
  bg.addColorStop(1, '#08101a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 900, 1200);

  ctx.strokeStyle = 'rgba(125, 255, 212, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 30; x < 900; x += 30) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1200); ctx.stroke();
  }
  for (let y = 30; y < 1200; y += 30) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(900, y); ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(125, 255, 212, 0.36)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 40, 40, 820, 1120, 18);
  ctx.stroke();
  // Corner brackets
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  [[64, 64, 1, 1], [836, 64, -1, 1], [64, 1136, 1, -1], [836, 1136, -1, -1]].forEach(([x, y, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x + 46 * sx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + 46 * sy);
    ctx.stroke();
  });

  drawHeader(ctx, identity, 'TOP SECRET // E-WASTE DOSSIER', accent);

  ctx.fillStyle = accent;
  ctx.font = `700 20px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(`FILE ${identity.code}`, 76, 152);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.textAlign = 'right';
  ctx.fillText(`DATE ${dateKey}`, 824, 152);
  ctx.textAlign = 'left';

  fitFont(ctx, identity.name, 700, 96, 54, '800', SANS);
  ctx.fillStyle = '#f2fffb';
  ctx.fillText(identity.name, 74, 262);

  // Red classified stamp
  ctx.save();
  ctx.translate(712, 216);
  ctx.rotate(-0.12);
  ctx.strokeStyle = 'rgba(255, 94, 108, 0.9)';
  ctx.lineWidth = 5;
  roundRectPath(ctx, -104, -42, 208, 84, 12);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 94, 108, 0.92)';
  ctx.font = `800 38px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('机 密', 0, 2);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Level bar
  roundRectPath(ctx, 74, 306, 752, 58, 10);
  ctx.fillStyle = 'rgba(125, 255, 212, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(125, 255, 212, 0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = `700 26px ${SANS}`;
  ctx.fillText(`故障等级：${identity.level}`, 96, 344);

  // Verdict block
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.font = `700 19px ${MONO}`;
  ctx.fillText('核心判词 // VERDICT', 76, 424);
  ctx.fillStyle = '#f2fffb';
  ctx.font = `800 38px ${SANS}`;
  wrapLines(ctx, identity.verdict, 730, 2).forEach((line, i) => ctx.fillText(line, 74, 482 + i * 54));

  // Two column fields
  const fields = [
    ['症状表现', identity.symptom],
    ['适配工种', identity.role],
    ['今日宜', identity.do],
    ['今日忌', identity.dont],
    ['隐藏属性', identity.hidden]
  ];
  let y = 616;
  fields.forEach(([label, value], index) => {
    const h = index === 4 ? 120 : 104;
    roundRectPath(ctx, 74, y, 752, h - 12, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 255, 212, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `700 20px ${MONO}`;
    ctx.fillText(label, 96, y + 34);
    ctx.fillStyle = '#d9ebe8';
    ctx.font = `600 26px ${SANS}`;
    wrapLines(ctx, value, 580, 2).forEach((line, i) => ctx.fillText(line, 232, y + 34 + i * 34));
    y += h;
  });

  ctx.fillStyle = 'rgba(125, 255, 212, 0.5)';
  ctx.font = `600 18px ${MONO}`;
  ctx.fillText('END OF FILE // LOOSECK LOCAL ARCHIVE', 74, 1122);
  drawBarcode(ctx, 600, 1096, 220, 28, 'rgba(125,255,212,0.5)');
}

export function drawEWasteCard(canvas, identity, template = 'badge', dateKey = localDateKey()) {
  if (!canvas || !identity) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  canvas.width = 900;
  canvas.height = 1200;
  ctx.clearRect(0, 0, 900, 1200);
  ctx.save();
  if (template === 'wanted') drawWanted(ctx, identity, dateKey);
  else if (template === 'dossier') drawDossier(ctx, identity, dateKey);
  else drawBadge(ctx, identity, dateKey);
  ctx.restore();
  return true;
}

const TEMPLATE = `
  <div class="mod-et">
    <div class="mod-et-bar">
      <div class="mod-et-meta">
        <span class="mod-et-date" data-et-date></span>
        <span class="mod-et-once" data-et-once>今日重抽 1 / 1</span>
      </div>
      <div class="mod-et-templates" role="group" aria-label="卡面模板">
        ${TEMPLATES.map((tpl, i) => `<button type="button" class="mod-et-tpl" data-et-template="${tpl.id}" aria-pressed="${i === 0 ? 'true' : 'false'}">${tpl.label}</button>`).join('')}
      </div>
    </div>

    <div class="mod-et-layout">
      <div class="mod-et-preview">
        <canvas class="mod-et-canvas" data-et-canvas width="900" height="1200" role="img" aria-label="今日电子垃圾身份卡预览"></canvas>
      </div>

      <div class="mod-et-side">
        <div class="mod-et-title">
          <span class="mod-et-kicker">E_WASTE_ID // DAILY DIAGNOSIS</span>
          <h3 class="mod-et-name" data-et-name>今日身份读取中…</h3>
          <span class="mod-et-code" data-et-code></span>
        </div>

        <dl class="mod-et-list">
          <div><dt>故障等级</dt><dd data-et-level></dd></div>
          <div><dt>核心判词</dt><dd data-et-verdict></dd></div>
          <div><dt>症状表现</dt><dd data-et-symptom></dd></div>
          <div><dt>适配工种</dt><dd data-et-role></dd></div>
          <div><dt>今日宜</dt><dd data-et-do></dd></div>
          <div><dt>今日忌</dt><dd data-et-dont></dd></div>
          <div><dt>隐藏属性</dt><dd data-et-hidden></dd></div>
        </dl>

        <div class="mod-et-actions">
          <button type="button" class="mod-et-btn mod-et-btn--primary" data-et-draw>重抽今日身份（1 次）</button>
          <button type="button" class="mod-et-btn" data-et-export>导出 PNG</button>
          <button type="button" class="mod-et-btn" data-et-copy>复制判词</button>
        </div>
      </div>
    </div>

    <p class="mod-et-status" data-et-status role="status" aria-live="polite"></p>
    <p class="mod-et-note">今日身份按本地日期固定，每天 00:00 刷新并恢复 1 次重抽；卡面与导出全部在本机完成，仅存当天抽到的身份，不上传。</p>
  </div>
`;

export function mount(host, context = {}) {
  const sfx = context.sfx || null;
  const sound = (cue, options) => { if (sfx) sfx.play(cue, options); };
  host.innerHTML = TEMPLATE;
  const root = host.querySelector('.mod-et');
  if (!root) return () => {};

  const abort = new AbortController();
  const { signal } = abort;
  const timers = createTimers();

  const tplButtons = Array.from(root.querySelectorAll('[data-et-template]'));
  const tplSegment = bindSegmented(root.querySelector('.mod-et-templates'), tplButtons, { signal });
  const dateEl = root.querySelector('[data-et-date]');
  const onceEl = root.querySelector('[data-et-once]');
  const canvas = root.querySelector('[data-et-canvas]');
  const nameEl = root.querySelector('[data-et-name]');
  const codeEl = root.querySelector('[data-et-code]');
  const levelEl = root.querySelector('[data-et-level]');
  const verdictEl = root.querySelector('[data-et-verdict]');
  const symptomEl = root.querySelector('[data-et-symptom]');
  const roleEl = root.querySelector('[data-et-role]');
  const doEl = root.querySelector('[data-et-do]');
  const dontEl = root.querySelector('[data-et-dont]');
  const hiddenEl = root.querySelector('[data-et-hidden]');
  const drawBtn = root.querySelector('[data-et-draw]');
  const exportBtn = root.querySelector('[data-et-export]');
  const copyBtn = root.querySelector('[data-et-copy]');
  const statusEl = root.querySelector('[data-et-status]');

  let state = loadDailyState();
  let template = TEMPLATES[0].id;
  let exportUrl = '';

  function currentIdentity() {
    return IDENTITIES[state.index] || IDENTITIES[0];
  }

  function setStatus(text, tone = 'idle') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
    pulseStatus(statusEl);
  }

  function syncRerollUi() {
    onceEl.textContent = state.rerolled ? '今日重抽 0 / 1' : '今日重抽 1 / 1';
    drawBtn.disabled = state.rerolled;
    drawBtn.textContent = state.rerolled ? '今日已重抽 · 明日刷新' : '重抽今日身份（1 次）';
  }

  function renderIdentity(animate = false) {
    const identity = currentIdentity();
    dateEl.textContent = `今日身份 · ${state.date}`;
    nameEl.textContent = identity.name;
    codeEl.textContent = `${identity.code} · ${identity.level}`;
    levelEl.textContent = identity.level;
    verdictEl.textContent = identity.verdict;
    symptomEl.textContent = identity.symptom;
    roleEl.textContent = identity.role;
    doEl.textContent = identity.do;
    dontEl.textContent = identity.dont;
    hiddenEl.textContent = identity.hidden;
    root.dataset.identity = identity.id;
    root.style.setProperty('--et-identity', identity.color);
    drawEWasteCard(canvas, identity, template, state.date);
    const templateLabel = TEMPLATES.find((item) => item.id === template)?.label || '工牌';
    canvas.setAttribute('aria-label', `今日电子垃圾身份：${identity.name}，${templateLabel} 模板`);
    syncRerollUi();

    if (animate && !prefersReducedMotion()) {
      const side = root.querySelector('.mod-et-side');
      if (side && typeof side.animate === 'function') {
        side.animate(
          [
            { opacity: 0.55, transform: 'translateY(6px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ],
          { duration: 220, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
      if (canvas && typeof canvas.animate === 'function') {
        canvas.animate(
          [
            { transform: 'rotateY(8deg) scale(0.985)', opacity: 0.55 },
            { transform: 'rotateY(0deg) scale(1)', opacity: 1 }
          ],
          { duration: 260, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' }
        );
      }
    }
  }

  function applyTemplate(next, playSound = true) {
    const target = TEMPLATES.find((item) => item.id === next) || TEMPLATES[0];
    template = target.id;
    tplButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.etTemplate === template)));
    root.dataset.template = template;
    if (tplSegment) tplSegment.move();
    renderIdentity(true);
    if (playSound) sound('lever');
    setStatus(`已切换到「${target.label}」卡面`, 'ok');
  }

  tplButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.etTemplate === template) return;
      applyTemplate(btn.dataset.etTemplate, true);
    }, { signal });
  });

  drawBtn.addEventListener('click', () => {
    if (state.rerolled) {
      setStatus('今天的重抽机会已经用完了，明天 00:00 刷新', 'warn');
      return;
    }
    const before = state.index;
    state.index = pickNextIdentityIndex(before);
    state.rerolled = true;
    writeJSON(STORE_KEY, state);
    renderIdentity(true);
    const identity = currentIdentity();
    setStatus(`重抽成功：今天是「${identity.name}」· 今日重抽机会已用完`, 'ok');
    sound('pickReveal');
  }, { signal });

  exportBtn.addEventListener('click', () => {
    const identity = currentIdentity();
    drawEWasteCard(canvas, identity, template, state.date);
    try {
      canvas.toBlob((blob) => {
        if (abort.signal.aborted) return;
        if (!blob) {
          setStatus('导出失败：当前浏览器无法生成 PNG', 'error');
          return;
        }
        if (exportUrl) URL.revokeObjectURL(exportUrl);
        exportUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = exportUrl;
        link.download = `looseck-ewaste-${identity.id}-${state.date}.png`;
        link.rel = 'noopener';
        document.body.append(link);
        link.click();
        link.remove();
        timers.set(() => {
          URL.revokeObjectURL(exportUrl);
          exportUrl = '';
        }, 2500);
        setStatus('身份卡 PNG 已开始下载', 'ok');
        sound('copyOk');
      }, 'image/png');
    } catch {
      setStatus('导出失败：当前浏览器无法生成 PNG', 'error');
    }
  }, { signal });

  copyBtn.addEventListener('click', async () => {
    const identity = currentIdentity();
    const text = `今天我是「${identity.name}」（${identity.code}）：${identity.verdict} ${identity.symptom}`;
    const ok = await copyText(text);
    copyBtn.textContent = ok ? '已复制 ✓' : '复制失败';
    copyBtn.dataset.copied = ok ? 'true' : 'false';
    if (ok) sound('copyOk');
    setStatus(ok ? '判词已复制，可发给同事对号入座' : '复制失败，请手动选中复制', ok ? 'ok' : 'error');
    timers.set(() => {
      if (!abort.signal.aborted) {
        copyBtn.textContent = '复制判词';
        copyBtn.dataset.copied = 'false';
      }
    }, 1600);
  }, { signal });

  root.dataset.template = template;
  renderIdentity(false);
  setStatus(state.rerolled ? '今日身份已定 · 今天的重抽机会已用完' : '今日身份已定 · 每天 00:00 刷新，当天还有 1 次重抽机会', 'idle');

  return () => {
    abort.abort();
    timers.clearAll();
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    tplSegment?.destroy?.();
    host.replaceChildren();
  };
}
