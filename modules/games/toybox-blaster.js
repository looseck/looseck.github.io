/* ==========================================================================
   TOYBOX_BLASTER.EXE — 糖豆玩具枪
   原生 Canvas 2D + ES Modules 的像素糖果双摇杆肉鸽射击（无限波次版）。
   零外部 API / CDN / 图片 / 字体 / 音频文件；进入才加载，退出全清理。
   ========================================================================== */

import {
  WORLD_W, WORLD_H, ARENA, MOBILE_WORLD_H, MOBILE_ARENA, PLAYER_BASE, WEAPONS, WEAPON_LIST, SKILL,
  ENEMY_TYPES, PICKUP_META, PICKUP_KINDS, CARDS, CARD_MAP, RECOVERY_MAP,
  SPECIAL_MAP, SPECIAL_CARDS, SPECIAL_FAMILY_META, SPECIAL_CAPS, specialCapInfo, canTakeSpecial, rollSpecialChoices, describeSpecials,
  BOSS_VARIANTS, bossVariantForWave, chargeNeedFor, SUPPLY_CHARGE, PORTAL, PLAYER_START,
  CONTRACTS, CONTRACT_LIST, CHAOS_RULES, isChaosWave,
  CARD_HAND_CAP, RARITIES, RARITY_ORDER, FAMILY_META, TERRAIN_META,
  ELEMENT_ICD, ELEMENT_META, ELEMENT_REACTIONS,
  BONDS, BOND_MAP, bondStates, bondPreview, cardBonds, GHOST_TEA_CARDS, ULTS, ULT_LIST, ULT_ENERGY_PER_KILL,
  BOSS_AFFIX_MAP, EXCLUSIVE_CARDS,
  buildArena, pickArenaTemplate, terrainAt, spikeIsActive, queryObstacleHit,
  resolveObstacleCollision, buildWavePlan, waveKind, waveScale, computeStats,
  cardPickValue, rollCardChoices, applyCardPick, totalCardCount, cardCapReached,
  describeUpgrades, createRng, damageFor, computeAccuracy, formatTime
} from './toybox-blaster-core.js';
import { PALETTE, createSprites, iconSvg, drawPixelText, paintBackground } from './toybox-blaster-sprites.js';
import { createRenderer } from './toybox-blaster-render.js';
import { createAudio } from './toybox-blaster-audio.js';

export const id = 'toybox-blaster';
export const title = '糖豆玩具枪';
export const status = 'available';

const RECORDS_KEY = 'mod-toybox-blaster-records-v1';
const CODEX_KEY = 'mod-toybox-blaster-codex-v1';
const STEP = 1 / 60;
const POOL = Object.freeze({
  bullets: 180,
  bigBubbles: 8,
  enemyBullets: 120,
  particles: 220,
  damageTexts: 40,
  pickups: 24,
  rings: 18,
  enemies: 40
});

// v8 双端视口：桌面保持 368×207 横屏整图；手机竖屏 204×272（3:4 纵向加长）看高地图局部，横屏 256×192；2× 像素输出
const MOBILE_VIEWS = Object.freeze({
  tall: Object.freeze({ id: 'tall', w: 204, h: 272, scale: 2 }),
  classic: Object.freeze({ id: 'classic', w: 256, h: 192, scale: 2 })
});
const DESKTOP_VIEW = Object.freeze({ id: 'desktop', w: WORLD_W, h: WORLD_H, scale: 1 });

let activeWorldW = WORLD_W;
let activeWorldH = WORLD_H;
let activeBounds = ARENA;

function spawnPoints() {
  const b = activeBounds;
  const midY = activeWorldH / 2;
  const pts = [
    [b.left + 18, b.top + 18], [activeWorldW / 2, b.top + 14], [b.right - 18, b.top + 18],
    [b.left + 16, midY], [b.right - 16, midY],
    [b.left + 18, b.bottom - 18], [activeWorldW / 2, b.bottom - 14], [b.right - 18, b.bottom - 18],
    [b.left + 56, b.top + 44], [b.right - 56, b.top + 44],
    [b.left + 56, b.bottom - 44], [b.right - 56, b.bottom - 44],
    [activeWorldW / 2, b.top + 54], [activeWorldW / 2, b.bottom - 46],
    [b.left + 92, midY], [b.right - 92, midY]
  ];
  if (activeWorldH > activeWorldH) {
    const extraStart = Math.min(b.bottom - 58, 212);
    pts.push(
      [b.left + 26, extraStart], [b.right - 26, extraStart],
      [activeWorldW / 2, extraStart + 24], [b.left + 84, extraStart + 46],
      [b.right - 84, extraStart + 46], [activeWorldW / 2, extraStart + 66]
    );
  }
  return pts;
}

const WEAPON_ICON = {
  peashooter: 'bean', 'toffee-rifle': 'double', 'lollipop-sniper': 'pierce',
  'bubble-shotgun': 'bounce', 'caramel-minigun': 'bolt', 'mint-laser': 'twin',
  'gum-bubbler': 'pudding', 'duck-homing': 'candy'
};

function defaultCodex() {
  return { cards: {}, weapons: {}, ults: {}, bonds: {}, specials: {}, enemies: {}, bosses: {}, affixes: {}, elements: {} };
}

function loadCodex() {
  try {
    const raw = window.localStorage.getItem(CODEX_KEY);
    if (!raw) return defaultCodex();
    const saved = JSON.parse(raw);
    return {
      cards: saved.cards && typeof saved.cards === 'object' ? saved.cards : {},
      weapons: saved.weapons && typeof saved.weapons === 'object' ? saved.weapons : {},
      ults: saved.ults && typeof saved.ults === 'object' ? saved.ults : {},
      bonds: saved.bonds && typeof saved.bonds === 'object' ? saved.bonds : {},
      specials: saved.specials && typeof saved.specials === 'object' ? saved.specials : {},
      enemies: saved.enemies && typeof saved.enemies === 'object' ? saved.enemies : {},
      bosses: saved.bosses && typeof saved.bosses === 'object' ? saved.bosses : {},
      affixes: saved.affixes && typeof saved.affixes === 'object' ? saved.affixes : {},
      elements: saved.elements && typeof saved.elements === 'object' ? saved.elements : {}
    };
  } catch (error) {
    return defaultCodex();
  }
}

function saveCodex(codex) {
  try { window.localStorage.setItem(CODEX_KEY, JSON.stringify(codex)); } catch (error) { /* storage unavailable */ }
}

function loadRecords() {
  const defaults = {
    bestScore: 0, bestWave: 0, bestTime: 0, shakeLevel: 1, lowHpGlow: true, music: true, sfx: true,
    musicVol: 0.8, sfxVol: 0.9, damageDisplay: 'full', autoFire: false, aimAssist: true,
    stickScale: 1, controlOpacity: 0.9, contract: 'none'
  };
  try {
    const raw = window.localStorage.getItem(RECORDS_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw);
    const savedShake = [0, 0.5, 1].includes(Number(saved.shakeLevel))
      ? Number(saved.shakeLevel)
      : (saved.shake === false ? 0 : 1);
    return {
      bestScore: Number(saved.bestScore) || 0,
      bestWave: Number(saved.bestWave) || 0,
      bestTime: Number(saved.bestTime) || 0,
      shakeLevel: savedShake,
      lowHpGlow: saved.lowHpGlow !== false,
      music: saved.music !== false,
      sfx: saved.sfx !== false,
      musicVol: Math.min(1, Math.max(0, Number.isFinite(Number(saved.musicVol)) ? Number(saved.musicVol) : 0.8)),
      sfxVol: Math.min(1, Math.max(0, Number.isFinite(Number(saved.sfxVol)) ? Number(saved.sfxVol) : 0.9)),
      damageDisplay: ['full', 'simple', 'off'].includes(saved.damageDisplay) ? saved.damageDisplay : 'full',
      autoFire: Boolean(saved.autoFire),
      aimAssist: saved.aimAssist !== false,
      stickScale: Math.min(1.3, Math.max(0.75, Number(saved.stickScale) || 1)),
      controlOpacity: Math.min(1, Math.max(0.35, Number.isFinite(Number(saved.controlOpacity)) ? Number(saved.controlOpacity) : 0.9)),
      contract: CONTRACTS[saved.contract] ? saved.contract : 'none'
    };
  } catch (error) {
    return defaults;
  }
}

function saveRecords(records) {
  try { window.localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (error) { /* storage unavailable */ }
}

function shuffle(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

function createPool(size, factory) {
  const arr = [];
  for (let i = 0; i < size; i += 1) { const item = factory(); item.active = false; arr.push(item); }
  return arr;
}

function alloc(pool) {
  for (let i = 0; i < pool.length; i += 1) {
    if (!pool[i].active) { pool[i].active = true; return pool[i]; }
  }
  return null;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function pointSegmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 0.00001) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function pointSegClosest(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 0.00001) return { x: x1, y: y1, dist: Math.hypot(px - x1, py - y1) };
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  return { x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
}

function templateHtml() {
  return `
  <div class="mod-toybox-root" data-touch="0" data-orientation="portrait" data-css-landscape="0" data-css-rotate="0" data-phase="ready" data-expanded="0" data-detail-pin-switch="1" data-view="desktop">
    <div class="mod-toybox-shell" data-shell>
      <div class="mod-toybox-topbar">
        <div class="mod-toybox-wavebox">
          <span class="mod-toybox-kicker">WAVE</span>
          <b data-wave>01</b>
          <span class="mod-toybox-kind" data-kind>普通波</span>
          <div class="mod-toybox-topmeta">
            <span class="mod-toybox-luck" data-luck>幸运 0</span>
            <span class="mod-toybox-remain">剩余 <b data-remaining>0</b></span>
            <span class="mod-toybox-combo" data-combo hidden>连杀 0</span>
          </div>
        </div>
        <div class="mod-toybox-scorebox">
          <span>得分</span>
          <b data-score>000000</b>
          <em data-best>最佳 W0</em>
        </div>
        <div class="mod-toybox-topactions">
          <button type="button" class="mod-toybox-mini" data-toggle-music aria-pressed="true">BGM</button>
          <button type="button" class="mod-toybox-mini" data-toggle-sfx aria-pressed="true">SFX</button>
          <button type="button" class="mod-toybox-mini mod-toybox-mini-pause" data-pause>暂停</button>
        </div>
      </div>
      <div class="mod-toybox-playfield">
        <div class="mod-toybox-boss" data-boss hidden>
          <div class="mod-toybox-boss-head">
            <span data-boss-name>失控发条糖果机</span>
            <b data-boss-pct>100%</b>
          </div>
          <div class="mod-toybox-boss-track"><i data-boss-fill></i></div>
        </div>
        <div class="mod-toybox-stagewrap">
          <div class="mod-toybox-stage" data-stage>
            <canvas width="${WORLD_W}" height="${activeWorldH}" data-canvas aria-label="糖豆玩具枪游戏舞台"></canvas>
            <div class="mod-toybox-ready" data-ready>
              <div class="mod-toybox-ready-card">
                <span class="mod-toybox-ready-kicker">TOYBOX_BLASTER.EXE // INFINITE</span>
                <h4>糖豆玩具枪</h4>
                <p class="mod-toybox-ready-lead">选开局大招与契约，无限波次闯关；拾取充能布丁弹补给卡，凑卡牌羁绊，击杀攒大招。</p>
                <section class="mod-toybox-ready-group" aria-label="开局大招">
                  <div class="mod-toybox-ready-label"><span>开局大招</span><small>选一个开局大杀器</small></div>
                  <div class="mod-toybox-ready-ult" data-ready-ults>
                    ${ULT_LIST.map((uid) => `<button type="button" class="mod-toybox-ult-pick" data-ult-pick="${uid}" aria-label="${ULTS[uid].name} · ${ULTS[uid].label}">${ULTS[uid].name}</button>`).join('')}
                  </div>
                  <small class="mod-toybox-ready-desc" data-ult-desc>${ULTS[ULT_LIST[0]].desc}</small>
                </section>
                <section class="mod-toybox-ready-group" aria-label="挑战契约">
                  <div class="mod-toybox-ready-label"><span>挑战契约</span><small>本局难度修正</small></div>
                  <div class="mod-toybox-ready-contract" data-ready-contracts>
                    ${CONTRACT_LIST.map((cid) => `<button type="button" class="mod-toybox-contract-pick" data-contract-pick="${cid}" aria-label="${CONTRACTS[cid].name} · ${CONTRACTS[cid].label}">${CONTRACTS[cid].name}</button>`).join('')}
                  </div>
                  <small class="mod-toybox-ready-desc" data-contract-desc>${CONTRACTS.none.desc}</small>
                </section>
                <div class="mod-toybox-ready-actions">
                  <button type="button" class="mod-toybox-btn mod-toybox-btn-primary" data-start>开始闯关</button>
                  <button type="button" class="mod-toybox-btn" data-open-codex>图鉴</button>
                </div>
                <span class="mod-toybox-ready-best" data-ready-best>最佳：W0 · 0 分</span>
              </div>
            </div>
            <!-- v8 移动端叠加式终端 HUD：顶部仅暂停/得分/大招细条 + BOSS 专属区 + 动态下半屏摇杆 + 升级提示 -->
            <div class="mod-toybox-mhud" data-mhud>
              <div class="mod-toybox-mtop">
                <button type="button" class="mod-toybox-mpause" data-pause-btn aria-label="暂停">
                  <svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="2" width="2.5" height="8"/><rect x="7.5" y="2" width="2.5" height="8"/></svg>
                </button>
                <div class="mod-toybox-mscorebox">
                  <span class="mod-toybox-mwaveid">W<b data-m-wave>01</b><i>·</i><em data-m-remaining>0</em></span>
                  <b class="mod-toybox-mscore" data-m-score>000000</b>
                </div>
                <button type="button" class="mod-toybox-multbar" data-ult-btn aria-label="大招充能">
                  <i class="mod-toybox-multfill" data-m-ult-fill></i>
                  <span class="mod-toybox-multlabel" data-m-ult-label>0/100</span>
                </button>
              </div>
              <div class="mod-toybox-mboss" data-mboss hidden>
                <div class="mod-toybox-mboss-head">
                  <span class="mod-toybox-mboss-badge" aria-hidden="true">
                    <svg viewBox="0 0 14 10"><path d="M1 9V2l3 2 3-3 3 3 3-2v7z"/><rect x="1" y="8" width="12" height="1.4"/></svg>
                  </span>
                  <b class="mod-toybox-mboss-tag">BOSS</b>
                  <span class="mod-toybox-mboss-name" data-mboss-name>糖果巨像</span>
                  <span class="mod-toybox-mboss-phase" data-mboss-phase>阶段 1/3</span>
                  <em class="mod-toybox-mboss-pct" data-mboss-pct>100%</em>
                </div>
                <div class="mod-toybox-mboss-main">
                  <i class="mod-toybox-mboss-white" data-mboss-white></i>
                  <i class="mod-toybox-mboss-fill" data-mboss-fill></i>
                  <i class="mod-toybox-mboss-shield" data-mboss-shield></i>
                  <div class="mod-toybox-mboss-ticks" aria-hidden="true"></div>
                </div>
                <div class="mod-toybox-mboss-tubes" aria-hidden="true">
                  <i><b data-mboss-tube="0"></b></i><i><b data-mboss-tube="1"></b></i><i><b data-mboss-tube="2"></b></i>
                  <i><b data-mboss-tube="3"></b></i><i><b data-mboss-tube="4"></b></i><i><b data-mboss-tube="5"></b></i>
                </div>
              </div>
              <div class="mod-toybox-mtouch" data-mtouch>
                <div class="mod-toybox-mstick" data-stick="move" data-knob="move">
                  <span class="mod-toybox-mstick-ring"></span>
                  <span class="mod-toybox-mstick-knob" data-knob-visual="move"></span>
                </div>
              </div>
              <div class="mod-toybox-levelup" data-levelup hidden><span>LEVEL UP!</span><small>升级 · 选择糖果强化</small></div>
            </div>
          </div>
        </div>
      </div>
      <div class="mod-toybox-statusbar" data-statusbar>
        <div class="mod-toybox-stat mod-toybox-hud-hp">
          <span>生命</span>
          <div class="mod-toybox-bar"><i data-hp-fill></i></div>
          <b data-hp-text>100/100</b>
        </div>
        <div class="mod-toybox-stat mod-toybox-hud-charge">
          <span>充能</span>
          <div class="mod-toybox-bar" data-charge-bar><i data-charge-fill></i></div>
          <b data-charge-text>0/8 布丁</b>
        </div>
        <div class="mod-toybox-stat mod-toybox-hud-ult">
          <span>大招</span>
          <div class="mod-toybox-bar" data-ult-bar><i data-ult-fill></i></div>
          <b data-ult-text>0/100</b>
        </div>
        <div class="mod-toybox-stat mod-toybox-stat-ammo">
          <span>弹药</span>
          <b data-ammo>14/14</b>
          <em data-reload></em>
        </div>
        <div class="mod-toybox-stat mod-toybox-stat-supply">
          <span>补给</span>
          <b data-supply>0/${CARD_HAND_CAP}</b>
        </div>
        <div class="mod-toybox-stat mod-toybox-stat-weapon">
          <span>武器</span>
          <b data-weapon>糖豆速射手枪</b>
        </div>
        <div class="mod-toybox-buffs" data-buffs></div>
      </div>
      <div class="mod-toybox-hints" data-hints>
        <span><kbd>WASD</kbd> / 方向键 移动</span>
        <span>鼠标瞄准 · <kbd>左键</kbd> 射击</span>
        <span>拾取充能布丁 · 充能条满弹出补给卡</span>
        <span><kbd>R</kbd> 换弹</span>
        <span><kbd>右键</kbd> 释放大招（能量满后）</span>
        <span><kbd>ESC</kbd> 暂停</span>
      </div>
    </div>
  </div>`;
}

function portalHtml() {
  return `
  <div class="mod-toybox-modal" data-weapon-modal hidden>
    <div class="mod-toybox-panel mod-toybox-panel-card" role="dialog" aria-modal="true" aria-label="选择开局武器">
      <span class="mod-toybox-panel-kicker">START LOADOUT</span>
      <h4>开局选一把玩具枪</h4>
      <p class="mod-toybox-panel-note">选完立刻进入无限闯关；之后可在糖果券里拿到二连发、穿透、反弹、双排子弹等枪械改装。</p>
      <div class="mod-toybox-cards mod-toybox-weapon-cards" data-weapon-cards></div>
    </div>
  </div>
  <div class="mod-toybox-modal" data-card-modal hidden>
    <div class="mod-toybox-panel mod-toybox-panel-card" role="dialog" aria-modal="true" aria-label="糖果券三选一">
      <span class="mod-toybox-panel-kicker" data-card-kicker>SUPPLY DROP</span>
      <h4 data-card-title>糖果券 · 三选一</h4>
      <p class="mod-toybox-panel-note" data-card-note></p>
      <div class="mod-toybox-cards" data-card-list></div>
      <div class="mod-toybox-panel-actions mod-toybox-card-actions">
        <button type="button" class="mod-toybox-btn" data-card-reroll>免费重抽（每局 1 次）</button>
      </div>
    </div>
  </div>
  <div class="mod-toybox-modal" data-special-modal hidden>
    <div class="mod-toybox-panel mod-toybox-panel-card mod-toybox-special-panel" role="dialog" aria-modal="true" aria-label="天使与恶魔二选一">
      <span class="mod-toybox-panel-kicker">BOSS BONUS · ANGEL OR DEMON</span>
      <h4 data-special-title>天使与恶魔 · 二选一</h4>
      <p class="mod-toybox-panel-note" data-special-note>击败改造 Boss 的额外奖励，神魔契约最多 3 张（天使/恶魔各最多 2 张、同卡仅 1 次），不占 12 张补给上限。</p>
      <div class="mod-toybox-cards" data-special-list></div>
      <div class="mod-toybox-panel-actions">
        <button type="button" class="mod-toybox-btn" data-special-skip>跳过 · 领奶油大餐（回 25% 生命 + 20 大招能量）</button>
      </div>
    </div>
  </div>
  <div class="mod-toybox-modal" data-pause-modal hidden>
    <div class="mod-toybox-panel mod-toybox-panel-pause" role="dialog" aria-modal="true" aria-label="暂停">
      <header class="mod-toybox-pause-head">
        <span class="mod-toybox-panel-kicker">PAUSED // SUGAR BREAK</span>
        <h4>暂停一下</h4>
        <p data-pause-sub>糖豆工坊暂时停工。</p>
      </header>
      <div class="mod-toybox-pause-tabs" role="tablist" aria-label="暂停分组">
        <button type="button" class="mod-toybox-pause-tab is-active" data-pause-tab="build" role="tab" aria-selected="true">本局构筑</button>
        <button type="button" class="mod-toybox-pause-tab" data-pause-tab="settings" role="tab" aria-selected="false">设置</button>
      </div>
      <div class="mod-toybox-pause-body" data-pause-body>
        <section class="mod-toybox-pause-pane" data-pause-pane="build" role="tabpanel" aria-label="本局构筑">
          <div class="mod-toybox-pause-cards" data-pause-cards></div>
        </section>
        <section class="mod-toybox-pause-pane" data-pause-pane="settings" role="tabpanel" aria-label="设置" hidden>
          <div class="mod-toybox-setting-group">
            <div class="mod-toybox-setting-group-title">声音</div>
            <div class="mod-toybox-setting-line">
              <button type="button" class="mod-toybox-toggles" data-setting-music aria-pressed="true">背景音乐：开</button>
              <label class="mod-toybox-slider"><span>音量 <b data-music-vol-label>80%</b></span><input type="range" min="0" max="100" step="5" value="80" data-setting-music-vol></label>
            </div>
            <div class="mod-toybox-setting-line">
              <button type="button" class="mod-toybox-toggles" data-setting-sfx aria-pressed="true">音效：开</button>
              <label class="mod-toybox-slider"><span>音量 <b data-sfx-vol-label>90%</b></span><input type="range" min="0" max="100" step="5" value="90" data-setting-sfx-vol></label>
            </div>
          </div>
          <div class="mod-toybox-setting-group">
            <div class="mod-toybox-setting-group-title">操控与反馈</div>
            <div class="mod-toybox-setting-grid">
              <label class="mod-toybox-slider"><span>摇杆大小 <b data-stick-scale-label>100%</b></span><input type="range" min="75" max="130" step="5" value="100" data-setting-stick-scale></label>
              <label class="mod-toybox-slider"><span>控件透明度 <b data-opacity-label>90%</b></span><input type="range" min="35" max="100" step="5" value="90" data-setting-opacity></label>
            </div>
            <div class="mod-toybox-setting-row">
              <button type="button" class="mod-toybox-toggles" data-setting-shake aria-pressed="true">屏幕震动：开</button>
              <button type="button" class="mod-toybox-toggles" data-setting-auto-fire aria-pressed="false">手机自动锁敌：开</button>
              <button type="button" class="mod-toybox-toggles" data-setting-aim-assist aria-pressed="true">自动优先威胁：开</button>
              <button type="button" class="mod-toybox-toggles" data-setting-damage aria-pressed="true">伤害数字：完整</button>
              <button type="button" class="mod-toybox-toggles" data-setting-lowhp aria-pressed="true">低血量红光：开</button>
            </div>
          </div>
        </section>
      </div>
      <footer class="mod-toybox-pause-foot">
        <div class="mod-toybox-panel-actions">
          <button type="button" class="mod-toybox-btn mod-toybox-btn-primary" data-resume>继续闯关</button>
          <button type="button" class="mod-toybox-btn" data-pause-codex>查看图鉴</button>
        </div>
        <div class="mod-toybox-pause-minor">
          <button type="button" class="mod-toybox-pause-link" data-restart>重新开始</button>
          <button type="button" class="mod-toybox-pause-link" data-quit>返回准备</button>
        </div>
      </footer>
    </div>
  </div>
  <div class="mod-toybox-modal" data-codex-modal hidden>
    <div class="mod-toybox-panel mod-toybox-panel-codex" role="dialog" aria-modal="true" aria-label="玩具图鉴">
      <span class="mod-toybox-panel-kicker">TOY CODEX</span>
      <h4>玩具图鉴</h4>
      <p class="mod-toybox-panel-note" data-codex-summary></p>
      <div class="mod-toybox-codex-tabs">
        <button type="button" class="mod-toybox-codex-tab is-active" data-codex-tab="cards">卡片</button>
        <button type="button" class="mod-toybox-codex-tab" data-codex-tab="weapons">枪械</button>
        <button type="button" class="mod-toybox-codex-tab" data-codex-tab="ults">大招</button>
        <button type="button" class="mod-toybox-codex-tab" data-codex-tab="bonds">羁绊</button>
        <button type="button" class="mod-toybox-codex-tab" data-codex-tab="elements">元素</button>
        <button type="button" class="mod-toybox-codex-tab" data-codex-tab="enemies">敌人</button>
        <button type="button" class="mod-toybox-codex-tab" data-codex-tab="bosses">Boss</button>
      </div>
      <div class="mod-toybox-codex-body" data-codex-body></div>
      <div class="mod-toybox-panel-actions">
        <button type="button" class="mod-toybox-btn" data-codex-reset>重置图鉴</button>
        <button type="button" class="mod-toybox-btn mod-toybox-btn-primary" data-codex-close>关闭图鉴</button>
      </div>
    </div>
  </div>
  <div class="mod-toybox-modal" data-result-modal hidden>
    <div class="mod-toybox-panel mod-toybox-panel-result" role="dialog" aria-modal="true" aria-label="闯关结算">
      <span class="mod-toybox-panel-kicker">RUN OVER</span>
      <h4>闯关结束</h4>
      <p class="mod-toybox-result-sub" data-result-sub></p>
      <div class="mod-toybox-stats" data-result-stats></div>
      <div class="mod-toybox-build" data-result-build></div>
      <div class="mod-toybox-panel-actions">
        <button type="button" class="mod-toybox-btn mod-toybox-btn-primary" data-retry>再来一局</button>
        <button type="button" class="mod-toybox-btn" data-result-quit>返回准备</button>
      </div>
    </div>
  </div>`;
}

export function mount(root, options = {}) {
  const reducedQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reducedMotion = Boolean(reducedQuery && reducedQuery.matches);
  const sprites = createSprites();
  const audio = createAudio();
  let records = loadRecords();
  let codex = loadCodex();
  let selectedUltId = 'sugar-overload';
  let selectedContractId = CONTRACTS[records.contract] ? records.contract : 'none';
  const READY_ULT_DESC = {
    'sugar-overload': '8 秒内射速 +40%、伤害 +25%；结束后短暂虚弱。',
    'time-stop': '敌人与敌弹静止 3.5 秒（Boss 缩短为 1.5 秒）。',
    'whale-rush': '大肥鲸全屏海浪横扫，击退敌人并重创 Boss。',
    'cream-barrier': '立刻获得 6 秒护盾并回复 20% 生命。'
  };
  let codexTab = 'cards';
  let cardLockTimerId = 0;
  let cardRevealTimerId = 0;
  let levelUpTimerId = 0;
  let stickHideTimer = 0;
  audio.setSettings({ music: records.music, sfx: records.sfx, musicVol: records.musicVol, sfxVol: records.sfxVol });

  root.innerHTML = templateHtml();
  const rootEl = root.querySelector('.mod-toybox-root');
  const portal = document.createElement('div');
  portal.className = 'mod-toybox-portal';
  portal.innerHTML = portalHtml();
  rootEl.appendChild(portal);

  const $ = (sel, base = rootEl) => base.querySelector(sel);
  const $$ = (sel, base = rootEl) => Array.from(base.querySelectorAll(sel));
  const qp = (sel) => portal.querySelector(sel);

  const el = {
    shell: $('[data-shell]'),
    stage: $('[data-stage]'),
    canvas: $('[data-canvas]'),
    ready: $('[data-ready]'),
    readyCard: $('.mod-toybox-ready-card'),
    readyUltDesc: $('[data-ult-desc]'),
    readyBest: $('[data-ready-best]'),
    startBtn: $('[data-start]'),
    readyUltPick: $('[data-ready-ults]'),
    readyContractPick: $('[data-ready-contracts]'),
    contractDesc: $('[data-contract-desc]'),
    remaining: $('[data-remaining]'),
    combo: $('[data-combo]'),
    openCodexBtn: $('[data-open-codex]'),
    ultFill: $('[data-ult-fill]'),
    ultBar: $('[data-ult-bar]'),
    ultText: $('[data-ult-text]'),
    ultBtn: $('[data-ult-btn]'),
    ultLabel: $('[data-ult-label]'),
    wave: $('[data-wave]'),
    kind: $('[data-kind]'),
    luck: $('[data-luck]'),
    score: $('[data-score]'),
    best: $('[data-best]'),
    toggleMusic: $('[data-toggle-music]'),
    toggleSfx: $('[data-toggle-sfx]'),
    pauseBtn: $('[data-pause]'),
    bossBar: $('[data-boss]'),
    bossName: $('[data-boss-name]'),
    bossPct: $('[data-boss-pct]'),
    bossFill: $('[data-boss-fill]'),
    hpFill: $('[data-hp-fill]'),
    hpText: $('[data-hp-text]'),
    chargeBar: $('[data-charge-bar]'),
    chargeFill: $('[data-charge-fill]'),
    chargeText: $('[data-charge-text]'),
    ammo: $('[data-ammo]'),
    reloadText: $('[data-reload]'),
    supply: $('[data-supply]'),
    weapon: $('[data-weapon]'),
    buffs: $('[data-buffs]'),
    hints: $('[data-hints]'),
    controls: $('[data-controls]'),
    pauseBtnTouch: $('[data-pause-btn]'),
    mWave: $('[data-m-wave]'),
    mRemaining: $('[data-m-remaining]'),
    mScore: $('[data-m-score]'),
    mUltFill: $('[data-m-ult-fill]'),
    mUltLabel: $('[data-m-ult-label]'),
    mtouch: $('[data-mtouch]'),
    mboss: $('[data-mboss]'),
    mbossName: $('[data-mboss-name]'),
    mbossPhase: $('[data-mboss-phase]'),
    mbossPct: $('[data-mboss-pct]'),
    mbossFill: $('[data-mboss-fill]'),
    mbossWhite: $('[data-mboss-white]'),
    mbossShield: $('[data-mboss-shield]'),
    mbossTubes: $$('[data-mboss-tube]'),
    mbossTicks: $('.mod-toybox-mboss-ticks'),
    levelUp: $('[data-levelup]'),
    sticks: {
      move: { el: $('[data-stick="move"]'), knob: $('[data-knob-visual="move"]'), active: false, pointerId: null, dx: 0, dy: 0, mag: 0, startX: 0, startY: 0, max: 34 },
      // 手机端只保留动态单移动摇杆；aim 作为兼容占位，不参与输入
      aim: { el: null, knob: null, active: false, pointerId: null, dx: 0, dy: 0, mag: 0 }
    },
    weaponModal: qp('[data-weapon-modal]'),
    weaponCards: qp('[data-weapon-cards]'),
    cardModal: qp('[data-card-modal]'),
    cardKicker: qp('[data-card-kicker]'),
    cardTitle: qp('[data-card-title]'),
    cardNote: qp('[data-card-note]'),
    cardList: qp('[data-card-list]'),
    cardReroll: qp('[data-card-reroll]'),
    pauseModal: qp('[data-pause-modal]'),
    pauseSub: qp('[data-pause-sub]'),
    pauseBody: qp('[data-pause-body]'),
    pauseCards: qp('[data-pause-cards]'),
    pauseTabs: Array.from(portal.querySelectorAll('[data-pause-tab]')),
    pausePanes: Array.from(portal.querySelectorAll('[data-pause-pane]')),
    specialModal: qp('[data-special-modal]'),
    specialList: qp('[data-special-list]'),
    specialNote: qp('[data-special-note]'),
    specialSkip: qp('[data-special-skip]'),
    codexModal: qp('[data-codex-modal]'),
    codexSummary: qp('[data-codex-summary]'),
    codexBody: qp('[data-codex-body]'),
    codexTabs: Array.from(portal.querySelectorAll('[data-codex-tab]')),
    codexClose: qp('[data-codex-close]'),
    codexReset: qp('[data-codex-reset]'),
    pauseCodexBtn: qp('[data-pause-codex]'),
    settingMusic: qp('[data-setting-music]'),
    settingSfx: qp('[data-setting-sfx]'),
    settingShake: qp('[data-setting-shake]'),
    settingMusicVol: qp('[data-setting-music-vol]'),
    settingSfxVol: qp('[data-setting-sfx-vol]'),
    settingStickScale: qp('[data-setting-stick-scale]'),
    settingOpacity: qp('[data-setting-opacity]'),
    settingAutoFire: qp('[data-setting-auto-fire]'),
    settingAimAssist: qp('[data-setting-aim-assist]'),
    settingDamage: qp('[data-setting-damage]'),
    settingLowHp: qp('[data-setting-lowhp]'),
    musicVolLabel: qp('[data-music-vol-label]'),
    sfxVolLabel: qp('[data-sfx-vol-label]'),
    stickScaleLabel: qp('[data-stick-scale-label]'),
    opacityLabel: qp('[data-opacity-label]'),
    resumeBtn: qp('[data-resume]'),
    restartBtn: qp('[data-restart]'),
    quitBtn: qp('[data-quit]'),
    resultModal: qp('[data-result-modal]'),
    resultSub: qp('[data-result-sub]'),
    resultStats: qp('[data-result-stats]'),
    resultBuild: qp('[data-result-build]'),
    retryBtn: qp('[data-retry]'),
    resultQuitBtn: qp('[data-result-quit]')
  };

  const renderer = createRenderer(el.canvas, sprites);
  const abort = new AbortController();
  const signal = abort.signal;
  const keys = new Set();
  const pointerState = { mouseDown: false, mouseWorldX: WORLD_W / 2, mouseWorldY: activeWorldH / 2, mouseInside: false };
  let rafId = 0;
  let lastTs = 0;
  let acc = 0;
  let perfEma = 16.7;
  let perfSlowFrames = 0;
  let perfFastFrames = 0;
  let stageScale = 1;
  let currentView = null;
  let resizeObserver = null;
  let disposed = false;
  let expanded = false;
  let expanding = false;
  let expandRaf = 0;
  let expandTimer = 0;
  let expandEndTimer = 0;
  let pinTimer = 0;
  let savedReadyScrollY = 0;
  let didSaveReadyScroll = false;
  let pinnedScrollY = 0;
  let pauseTab = 'build';
  let restartArmed = false;
  let restartArmTimer = 0;
  let quitArmed = false;
  let quitArmTimer = 0;

  /* ---------------------------- Run state -------------------------------- */

  let g = null;
  let enemySeq = 1;

  function detectTouch() {
    // v7：用 pointer coarse / any-pointer coarse + 真实触摸点数判定触屏；不写死 UA，也不单凭 hover:none（部分桌面无鼠标模拟环境会误报）
    const coarse = window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(any-pointer: coarse)').matches);
    return Boolean(coarse || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0));
  }

  function recordCodex(kind, id) {
    if (!id || !codex || !codex[kind]) return;
    codex[kind][id] = (codex[kind][id] || 0) + 1;
    saveCodex(codex);
  }

  function recordCodexOnce(kind, id) {
    if (!id || !codex || !codex[kind]) return;
    if (codex[kind][id]) return;
    codex[kind][id] = 1;
    saveCodex(codex);
  }

  function recordCodexBond(id, count) {
    if (!id || !codex || !codex.bonds) return;
    if ((codex.bonds[id] || 0) < count) {
      codex.bonds[id] = count;
      saveCodex(codex);
    }
  }

  function syncCodexBonds(upgrades) {
    const counts = bondCountsSafe(upgrades);
    for (const bid of Object.keys(counts)) recordCodexBond(bid, counts[bid]);
  }

  function bondCountsSafe(upgrades) {
    const counts = { 'popcorn-frenzy': 0, 'hard-candy-line': 0, 'lucky-dessert': 0, 'sniper-club': 0, 'ghost-tea': 0 };
    for (const st of bondStates(upgrades)) counts[st.id] = st.count;
    return counts;
  }

  function createRunState(weaponId = 'peashooter') {
    const rng = createRng(((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 1e9)) >>> 0 || 1);
    const arena = buildArena('birthday', activeWorldH > WORLD_H);
    return {
      phase: 'ready',
      worldW: activeWorldW,
      worldH: activeWorldH,
      bounds: activeBounds,
      arenaTall: activeWorldH > WORLD_H,
      mBoss: { wasAlive: false, prevHp: 0, delayedHp: 0, maxHp: 1, name: '', phase: 1, shield: 0,
        hitUntil: 0, phaseUntil: 0, dyingUntil: 0, lastUpdate: 0 },
      time: 0,
      wave: 0,
      waveKind: 'normal',
      wavePlan: null,
      luck: 0,
      rng,
      arena,
      arenaId: arena.id,
      lastArenaId: '',
      reducedMotion,
      damageDisplayMode: records.damageDisplay,
      inputMode: detectTouch() ? 'touch' : 'mouse',
      mouse: { x: pointerState.mouseWorldX, y: pointerState.mouseWorldY, active: false },
      camera: { x: 0, y: 0, w: WORLD_W, h: activeWorldH, scale: 1, mode: 'desktop', targetX: 0, targetY: 0 },
      autoAim: { active: false, moving: false, targetId: 0, x: 0, y: 0, radius: 0 },
      keysDown: 0,
      shake: 0,
      shakeEnabled: records.shakeLevel > 0,
      shakeLevel: records.shakeLevel,
      lowFx: false,
      player: {
        x: PLAYER_START.x, y: PLAYER_START.y, radius: PLAYER_BASE.radius,
        hp: 100, maxHp: 100, stats: computeStats({}, weaponId), upgrades: {}, specials: [], weaponId,
        ammo: 0, magazine: 0, reloadTimer: 0, reloadTotal: 0.5,
        charge: 0, chargeNeed: chargeNeedFor(0), recoveryCount: 0, chargeReadyPlayed: false, invuln: 0, shieldTimer: 0, speedBoostTimer: 0,
        autoShieldTimer: 0, burstQueue: [], burstIndex: 0, burstTimer: 0,
        speedPadTimer: 0, speedPadDx: 0, speedPadDy: 0,
        aimAngle: 0, moving: false, moveEngaged: false, autoAimTargetId: 0, walkClock: 0, stepTimer: 0, stepToggle: 0,
        hurtFlash: 0, fireAnim: 0, fireTimer: 0, padCd: 0, spikeCd: 0, spikeSoundCd: 0, terrainKey: '',
        hpBarTimer: 0, hpBarFlash: 0, hpBarHeal: 0, lastHpShown: 100
      },
      enemies: [],
      bullets: createPool(POOL.bullets, () => ({ x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, life: 0, maxLife: 1, damage: 1, radius: 1.6, pierceLeft: 0, bounceLeft: 0, color: 'i', hitIds: [] })),
      bigBubbles: createPool(POOL.bigBubbles, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, radius: SKILL.radiusProjectile })),
      gumZones: [],
      enemyBullets: createPool(POOL.enemyBullets, () => ({ x: 0, y: 0, vx: 0, vy: 0, radius: 3, life: 0, damage: 5, kind: 'drop' })),
      particles: createPool(POOL.particles, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: 'w', size: 2, gravity: 0 })),
      damageTexts: createPool(POOL.damageTexts, () => ({ x: 0, y: 0, vy: 0, text: '', life: 0, maxLife: 0.6, color: PALETTE.c, scale: 1 })),
      pickups: createPool(POOL.pickups, () => ({ kind: 'candy', x: 0, y: 0, age: 0, life: 12 })),
      rings: createPool(POOL.rings, () => ({ x: 0, y: 0, radius: 0, maxRadius: 20, life: 0, maxLife: 0.3, color: 'w' })),
      stats: { shots: 0, hits: 0, crits: 0, kills: 0, score: 0, time: 0, pickups: 0, bossKills: 0, cardsPicked: 0 },
      choices: [],
      specialChoices: [],
      recoveryMode: false,
      cardMode: 'supply',
      cardReturnPhase: 'playing',
      pendingSpecial: false,
      specialPicked: 0,
      portal: null,
      vacuum: false,
      lastSpawnPoint: null,
      spawnCursor: 0,
      banner: null,
      waveTime: 0,
      waveSpawnIndex: 0,
      waveClearDelay: 0,
      boss: null,
      result: null,
      ultId: ULTS[selectedUltId] ? selectedUltId : 'sugar-overload',
      ultEnergy: 0,
      ultCooldown: 0,
      ultFreeze: 0,
      ultBuffTimer: 0,
      ultWeakTimer: 0,
      ultWhale: null,
      ultReadyPlayed: false,
      blasts: [],
      zaps: [],
      fireBombs: [],
      reactions: [],
      contractId: selectedContractId,
      chaosRule: null,
      cardLockUntil: 0,
      cardNeedsRelease: false,
      freeRerollUsed: false,
      supplyOffers: 0,
      combo: 0,
      comboTimer: 0,
      comboMax: 0,
      noHitWave: false,
      stats: { shots: 0, hits: 0, crits: 0, kills: 0, score: 0, time: 0, pickups: 0, bossKills: 0, cardsPicked: 0, ultsUsed: 0 }
    };
  }

  function applyContractToStats(stats) {
    const c = CONTRACTS[g.contractId] || CONTRACTS.none;
    stats.luckBonus = (stats.luckBonus || 0) + (c.luck || 0);
    stats.chargeGain = (stats.chargeGain || 1) * (c.chargeGain || 1);
  }

  function resetRun(weaponId) {
    enemySeq = 1;
    g = createRunState(weaponId);
    const p = g.player;
    p.stats = computeStats({}, weaponId);
    applyContractToStats(p.stats);
    const stats = p.stats;
    p.maxHp = stats.maxHp;
    p.hp = stats.maxHp;
    p.ammo = stats.magazine;
    p.magazine = stats.magazine;
    p.reloadTotal = stats.reloadTime;
    p.chargeNeed = chargeNeedFor(0);
    p.charge = 0;
    p.hpBarTimer = 2.2;
    p.hpBarFlash = 0; p.hpBarHeal = 0; p.lastHpShown = p.hp;
    g.mBoss = { wasAlive: false, prevHp: 0, delayedHp: 0, maxHp: 1, name: '', phase: 1, shield: 0,
      hitUntil: 0, phaseUntil: 0, dyingUntil: 0, lastUpdate: 0 };
    if (el.levelUp) el.levelUp.hidden = true;
    if (el.mboss) el.mboss.hidden = true;
    if (el.cardModal) { el.cardModal.hidden = true; el.cardModal.classList.remove('is-reveal'); }
    if (el.specialModal) el.specialModal.hidden = true;
    if (el.pauseModal) el.pauseModal.hidden = true;
    g.mouse.x = pointerState.mouseWorldX;
    g.mouse.y = pointerState.mouseWorldY;
    setCameraView(currentView || DESKTOP_VIEW, true);
  }

  /* ---------------------------- Camera ----------------------------------- */

  function clampCamera() {
    if (!g || !g.camera) return;
    const cam = g.camera;
    const maxX = Math.max(0, WORLD_W - cam.w);
    const maxY = Math.max(0, activeWorldH - cam.h);
    cam.x = clamp(cam.x, 0, maxX);
    cam.y = clamp(cam.y, 0, maxY);
  }

  function snapCamera() {
    if (!g || !g.camera) return;
    const p = g.player;
    const cam = g.camera;
    const maxX = Math.max(0, WORLD_W - cam.w);
    const maxY = Math.max(0, activeWorldH - cam.h);
    cam.x = maxX > 0 ? clamp(p.x - cam.w * 0.5, 0, maxX) : 0;
    cam.y = maxY > 0 ? clamp(p.y - cam.h * 0.5, 0, maxY) : 0;
    cam.targetX = cam.x;
    cam.targetY = cam.y;
  }

  function setCameraView(view, resetToPlayer = false) {
    if (!g || !g.camera || !view) return;
    const cam = g.camera;
    const tall = view.id !== 'desktop';
    activeWorldW = WORLD_W;
    activeWorldH = tall ? Math.max(MOBILE_WORLD_H, Math.ceil(view.h)) : WORLD_H;
    activeBounds = tall
      ? { left: MOBILE_ARENA.left, top: MOBILE_ARENA.top, right: MOBILE_ARENA.right, bottom: Math.max(MOBILE_ARENA.bottom, activeWorldH - 10) }
      : ARENA;
    if (tall && sprites.backgroundTall && (sprites.backgroundTall.height !== activeWorldH || sprites.backgroundTall.width !== WORLD_W)) {
      sprites.backgroundTall = paintBackground(activeWorldH);
    }
    g.worldW = activeWorldW;
    g.worldH = activeWorldH;
    g.bounds = activeBounds;
    if (tall !== g.arenaTall) {
      g.arenaTall = tall;
      if (g.phase === 'ready') {
        g.arena = buildArena(g.arenaId || 'birthday', tall);
      }
    }
    const changed = cam.w !== view.w || cam.h !== view.h || cam.scale !== view.scale || cam.mode !== view.id;
    cam.w = view.w;
    cam.h = view.h;
    cam.scale = view.scale;
    cam.mode = view.id;
    const cw = Math.round(view.w * view.scale);
    const ch = Math.round(view.h * view.scale);
    if (el.canvas.width !== cw) el.canvas.width = cw;
    if (el.canvas.height !== ch) el.canvas.height = ch;
    if (changed || resetToPlayer) snapCamera();
    else clampCamera();
  }

  // 移动端水平平滑跟随 + 小死区；垂直按地图/视口差值轻跟随并夹紧；边界绝不露空
  function updateCamera(dt) {
    if (!g || !g.camera) return;
    const p = g.player;
    const cam = g.camera;
    const maxX = Math.max(0, WORLD_W - cam.w);
    const maxY = Math.max(0, activeWorldH - cam.h);
    let tx = cam.x;
    let ty = cam.y;
    if (maxX > 0) {
      const half = cam.w * 0.5;
      const dead = Math.min(12, cam.w * 0.06);
      const center = cam.x + half;
      if (p.x > center + dead) tx = p.x - half - dead;
      else if (p.x < center - dead) tx = p.x - half + dead;
      tx = clamp(tx, 0, maxX);
    } else tx = 0;
    if (maxY > 0) {
      const half = cam.h * 0.5;
      const dead = Math.min(8, cam.h * 0.05);
      const center = cam.y + half;
      if (p.y > center + dead) ty = p.y - half - dead;
      else if (p.y < center - dead) ty = p.y - half + dead;
      ty = clamp(ty, 0, maxY);
    } else ty = 0;
    cam.targetX = tx;
    cam.targetY = ty;
    const step = dt > 0 ? 1 - Math.exp(-dt * 10) : 1;
    cam.x += (tx - cam.x) * step;
    cam.y += (ty - cam.y) * step;
    clampCamera();
  }

  function inCameraView(x, y, margin = 4) {
    if (!g || !g.camera) return true;
    const cam = g.camera;
    if (cam.w >= WORLD_W && cam.h >= activeWorldH) return true;
    return x >= cam.x - margin && x <= cam.x + cam.w + margin && y >= cam.y - margin && y <= cam.y + cam.h + margin;
  }

  function autoAimLineClear(x0, y0, x1, y1) {
    if (!g) return false;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / 5));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (queryObstacleHit(x0 + dx * t, y0 + dy * t, 1.5, g.arena.obstacles)) return false;
    }
    return true;
  }

  /* ---------------------------- Pools / effects -------------------------- */

  function spawnParticles(x, y, count, colors, speed = 60, options = {}) {
    const effectiveCount = g && g.lowFx ? Math.max(1, Math.ceil(count * 0.5)) : count;
    for (let i = 0; i < effectiveCount; i += 1) {
      const p = alloc(g.particles);
      if (!p) return;
      const ang = (g.rng() * Math.PI * 2);
      const sp = speed * (0.35 + g.rng() * 0.9);
      p.x = x + (g.rng() - 0.5) * 3;
      p.y = y + (g.rng() - 0.5) * 3;
      p.vx = Math.cos(ang) * sp + (options.vx || 0);
      p.vy = Math.sin(ang) * sp + (options.vy || 0);
      p.maxLife = 0.25 + g.rng() * 0.3;
      p.life = p.maxLife;
      p.color = colors[Math.floor(g.rng() * colors.length)] || 'w';
      p.size = options.size || (1 + Math.floor(g.rng() * 2));
      p.gravity = options.gravity || 0;
    }
  }

  function addFloat(x, y, text, color = PALETTE.c, scale = 1, life = 0.65) {
    const d = alloc(g.damageTexts);
    if (!d) return;
    d.x = x; d.y = y; d.vy = -22; d.text = String(text);
    d.maxLife = life; d.life = life; d.color = color; d.scale = scale;
  }

  function addRing(x, y, maxRadius, color = 'w', life = 0.3) {
    const r = alloc(g.rings);
    if (!r) return;
    r.x = x; r.y = y; r.radius = 2; r.maxRadius = maxRadius; r.life = life; r.maxLife = life; r.color = color;
  }

  function addShake(amount) {
    if (!g || !g.shakeEnabled || g.reducedMotion) return;
    g.shake = Math.max(g.shake, amount * (g.shakeLevel || 1));
  }

  /* ---------------------------- Wave flow -------------------------------- */

  function spawnPointFor(radius) {
    const p = g.player;
    const cam = g.camera;
    const narrow = Boolean(cam && (cam.w < activeWorldW || cam.h < activeWorldH));
    const candidates = [];
    if (narrow) {
      // 移动端视口更窄：优先在当前可见镜头内、留出画布边距的位置生成，避免刷在屏幕外远处卡住
      const vx0 = Math.max(activeBounds.left + 14, cam.x + 14);
      const vx1 = Math.min(activeBounds.right - 14, cam.x + cam.w - 14);
      const vy0 = Math.max(activeBounds.top + 14, cam.y + 14);
      const vy1 = Math.min(activeBounds.bottom - 14, cam.y + cam.h - 14);
      if (vx1 > vx0 && vy1 > vy0) {
        for (let i = 0; i < 12; i += 1) candidates.push({ x: vx0 + g.rng() * (vx1 - vx0), y: vy0 + g.rng() * (vy1 - vy0) });
      }
    }
    for (let i = 0; i < 6; i += 1) {
      candidates.push({
        x: activeBounds.left + 16 + g.rng() * (activeBounds.right - activeBounds.left - 32),
        y: activeBounds.top + 16 + g.rng() * (activeBounds.bottom - activeBounds.top - 32)
      });
    }
    const edge = shuffle(spawnPoints(), g.rng);
    for (const pt of edge) {
      candidates.push({ x: pt[0] + (g.rng() - 0.5) * 18, y: pt[1] + (g.rng() - 0.5) * 14 });
    }
    const valid = [];
    for (const c of candidates) {
      const pt = { x: c.x, y: c.y };
      resolveObstacleCollision(pt, radius + 1, g.arena.obstacles, activeBounds);
      const d = Math.hypot(pt.x - p.x, pt.y - p.y);
      if (d < 58 || queryObstacleHit(pt.x, pt.y, radius + 1, g.arena.obstacles)) continue;
      // 尽量避开上一次刷怪点，避免所有敌人从同一个角落排队出来
      const last = g.lastSpawnPoint;
      if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 26) continue;
      valid.push(pt);
    }
    let chosen = null;
    if (narrow) {
      // 严格限定在当前镜头可见矩形内（不借用 inCameraView 的越界余量），避免生成在屏幕仍看不见的边缘
      const vxMin = Math.max(activeBounds.left + 2, cam.x + 2);
      const vxMax = Math.min(activeBounds.right - 2, cam.x + cam.w - 2);
      const vyMin = Math.max(activeBounds.top + 2, cam.y + 2);
      const vyMax = Math.min(activeBounds.bottom - 2, cam.y + cam.h - 2);
      const visible = valid.filter((pt) => pt.x >= vxMin && pt.x <= vxMax && pt.y >= vyMin && pt.y <= vyMax);
      if (visible.length) chosen = visible[Math.floor(g.rng() * visible.length)];
    }
    if (!chosen && valid.length) chosen = valid[Math.floor(g.rng() * valid.length)];
    if (!chosen && narrow) {
      // 保底：在当前镜头内再试一轮（可放宽与玩家距离，但不越过障碍/世界边界）
      for (let i = 0; i < 40 && !chosen; i += 1) {
        const x = clamp(cam.x + 12 + g.rng() * Math.max(1, cam.w - 24), activeBounds.left + radius + 2, activeBounds.right - radius - 2);
        const y = clamp(cam.y + 12 + g.rng() * Math.max(1, cam.h - 24), activeBounds.top + radius + 2, activeBounds.bottom - radius - 2);
        if (queryObstacleHit(x, y, radius + 1, g.arena.obstacles)) continue;
        if (Math.hypot(x - p.x, y - p.y) < 26) continue;
        chosen = { x, y };
      }
    }
    const fallback = chosen || { x: activeBounds.left + 22, y: activeBounds.top + 22 };
    g.lastSpawnPoint = fallback;
    return fallback;
  }

  function freeSpawnPointNear(x, y, radius) {
    const bounds = activeBounds;
    const obstacles = g.arena.obstacles;
    const baseX = clamp(Number(x) || 0, bounds.left + radius, bounds.right - radius);
    const baseY = clamp(Number(y) || 0, bounds.top + radius, bounds.bottom - radius);
    const pt = { x: baseX, y: baseY };
    resolveObstacleCollision(pt, radius, obstacles, bounds);
    if (!queryObstacleHit(pt.x, pt.y, Math.max(0, radius - 0.01), obstacles)) return pt;
    // 父怪贴墙时，在周围一圈找最近的合法落点，避免分裂 / 召唤怪直接刷进障碍物
    for (const dist of [radius + 4, radius + 10, radius + 18, radius + 28, radius + 40]) {
      for (let k = 0; k < 16; k += 1) {
        const ang = (k / 16) * Math.PI * 2;
        const cx = clamp(baseX + Math.cos(ang) * dist, bounds.left + radius, bounds.right - radius);
        const cy = clamp(baseY + Math.sin(ang) * dist, bounds.top + radius, bounds.bottom - radius);
        if (!queryObstacleHit(cx, cy, Math.max(0, radius - 0.01), obstacles)) return { x: cx, y: cy };
      }
    }
    return spawnPointFor(radius);
  }

  function spawnEnemy(type, x, y, enemyOptions = {}) {
    const def = ENEMY_TYPES[type];
    if (!def) return null;
    if (g.enemies.filter((e) => !e.dead).length >= POOL.enemies - 1) return null;
    if ((x === undefined || y === undefined || x === null || y === null) && def.obstacleBound) {
      const obs = g.arena.obstacles;
      if (obs.length) {
        const cam = g.camera;
        const visibleObs = cam && (cam.w < activeWorldW || cam.h < activeWorldH)
          ? obs.filter((o) => o.x + o.w > cam.x - 10 && o.x < cam.x + cam.w + 10 && o.y + o.h > cam.y - 10 && o.y < cam.y + cam.h + 10)
          : obs;
        const pool = visibleObs.length ? visibleObs : obs;
        const o = pool[Math.floor(g.rng() * pool.length)];
        x = clamp(o.x + o.w / 2 + (g.rng() - 0.5) * 6, activeBounds.left + def.radius, activeBounds.right - def.radius);
        y = clamp(o.y - def.radius, activeBounds.top + def.radius, activeBounds.bottom - def.radius);
      }
    }
    if (x === undefined || y === undefined || x === null || y === null) {
      const pt = spawnPointFor(def.radius);
      x = pt.x; y = pt.y;
    } else if (!def.obstacleBound) {
      const pt = freeSpawnPointNear(x, y, def.radius);
      x = pt.x; y = pt.y;
    }
    const scale = enemyOptions.scale || (g.wavePlan ? g.wavePlan.scale : waveScale(Math.max(1, g.wave || 1)));
    const elite = Boolean(enemyOptions.elite);
    let hpScale = scale.hp * (elite ? 1.5 : 1);
    let scoreScale = scale.score * (elite ? 2 : 1);
    let bossVariant = null;
    if (def.boss) {
      const tier = enemyOptions.tier || 1;
      const vid = enemyOptions.variant || (g.wavePlan && g.wavePlan.variant) || bossVariantForWave(g.wave || 10).id;
      bossVariant = BOSS_VARIANTS.find((v) => v.id === vid) || BOSS_VARIANTS[0];
      hpScale = (1 + 0.35 * (tier - 1)) * (bossVariant.base === 'block' ? 1.1 : 1);
      scoreScale = scale.score * (1 + 0.25 * (tier - 1));
    }
    if (enemyOptions.hpMult) hpScale *= enemyOptions.hpMult;
    const contract = CONTRACTS[g.contractId] || CONTRACTS.none;
    const chaos = g.chaosRule || { enemyHp: 1, enemyDamage: 1, enemySpeed: 1 };
    hpScale *= (contract.enemyHp || 1) * (chaos.enemyHp || 1);
    const hp = Math.max(1, Math.round(def.hp * hpScale));
    const angleToPlayer = Math.atan2(g.player.y - y, g.player.x - x);
    const affixes = def.boss ? (enemyOptions.affixes || (g.wavePlan && g.wavePlan.bossAffixes) || []) : [];
    const baseSpeedMult = scale.speed || 1;
    let firstTimer = 0.25 + g.rng() * 0.55;
    if (type === 'mouse') firstTimer = (def.chaseTime || 2.8) * (0.8 + g.rng() * 0.3);
    else if (type === 'cannon' || type === 'bouncer' || type === 'laser' || type === 'shielder' || type === 'blinker') {
      firstTimer = (enemyOptions.windOffset || 0.6) + g.rng() * 0.9;
    }
    const speedMod = (contract.enemySpeed || 1) * (chaos.enemySpeed || 1);
    const dmgMod = (contract.enemyDamage || 1) * (chaos.enemyDamage || 1);
    const e = {
      id: enemySeq++, type, x, y, radius: def.radius, hp, maxHp: hp,
      damageMult: (enemyOptions.damageMult || scale.damage) * (elite ? 1.2 : 1) * dmgMod,
      speedMult: (scale.speed || 1) * speedMod,
      elite, score: Math.round(def.score * scoreScale),
      state: def.boss ? 'idle' : 'idle', timer: firstTimer,
      attackTimer: def.attackInterval ? def.attackInterval * (0.6 + g.rng() * 0.4) : 0,
      hopLeft: 0, vx: 0, vy: 0, angle: angleToPlayer, dir: g.rng() < 0.5 ? -1 : 1,
      hitFlash: 0, invuln: def.obstacleBound ? 0 : 0.05, dead: false, seed: g.rng(),
      fuseTick: 0, shieldTimer: 0, revived: false, reviveLeft: def.reviveCount || 0,
      beamAngle: angleToPlayer, blinkAngle: angleToPlayer,
      bossState: 'idle', bossPhase: 1, bossTier: enemyOptions.tier || 1,
      bossVariant: bossVariant ? bossVariant.id : '',
      bossBase: bossVariant ? bossVariant.base : '',
      bossName: bossVariant ? bossVariant.name : def.name,
      throwTimer: def.throwInterval ? def.throwInterval * 0.7 : 0,
      ringTimer: def.ringInterval || 0, summonTimer: def.summonInterval ? def.summonInterval * 0.9 : 0,
      chargeCooldown: 2.2, bossChargeTimer: 0, bossThrowAnim: 0,
      baseSpeedMult: (scale.speed || 1) * speedMod, slowTimer: 0, slowMult: 1, hasteTimer: 0, lastHitTime: -99,
      poisonTime: 0, poisonDps: 0, poisonTick: 0, freezeTimer: 0, iceStacks: 0, fireMarks: 0,
      poisonCd: 0, thunderCd: 0, iceHitCd: 0, fireHitCd: 0, fireLock: 0, freezeLock: 0, reactionCd: 0,
      iceSlowTimer: 0, vulnTimer: 0, vulnMult: 1,
      affixes, bossShield: 0, affixLaserTimer: 6, affixThornCd: 0, splitDone: 0, clownBomb: false,
      phaseTimer: 0, pulseTimer: 0, curlState: 'open', summonedBy: 0, minionSeq: 0, exploded: false
    };
    if (def.boss && affixes.includes('sugar-shell')) {
      e.bossShield = Math.round(hp * 0.25);
    }
    g.enemies.push(e);
    if (def.boss) {
      g.boss = e;
      recordCodex('bosses', e.bossVariant || e.bossBase || 'boss');
      for (const af of affixes) recordCodex('affixes', af);
      audio.sfx('boss_roar');
    } else {
      recordCodex('enemies', type);
    }
    return e;
  }

  function clearTransientEffects() {
    g.enemyBullets.forEach((b) => { b.active = false; });
    g.bullets.forEach((b) => { b.active = false; });
    g.bigBubbles.forEach((b) => { b.active = false; });
    g.pickups.forEach((p) => { p.active = false; });
    g.particles.forEach((p) => { p.active = false; });
    g.rings.forEach((r) => { r.active = false; });
    g.damageTexts.forEach((d) => { d.active = false; d.text = ''; d.life = 0; });
    if (g.gumZones) g.gumZones.length = 0;
    if (g.player) { g.player.burstQueue = []; g.player.burstTimer = 0; }
    if (g.blasts) g.blasts.length = 0;
    if (g.zaps) g.zaps.length = 0;
    if (g.fireBombs) g.fireBombs.length = 0;
    if (g.reactions) g.reactions.length = 0;
  }

  function startWave(waveNumber) {
    if (!g) return;
    g.wave = waveNumber;
    g.wavePlan = buildWavePlan(waveNumber, g.rng);
    g.waveKind = g.wavePlan.kind;
    g.chaosRule = g.wavePlan.chaosRuleId ? (CHAOS_RULES.find((r) => r.id === g.wavePlan.chaosRuleId) || null) : null;
    g.noHitWave = true;
    const templateId = pickArenaTemplate(waveNumber, g.rng, g.lastArenaId);
    g.arena = buildArena(templateId, activeWorldH > WORLD_H);
    g.arenaTall = activeWorldH > WORLD_H;
    g.arenaId = g.arena.id;
    g.lastArenaId = g.arena.id;
    g.waveTime = 0;
    g.waveSpawnIndex = 0;
    g.waveClearDelay = 0;
    g.boss = null;
    g.portal = null;
    g.vacuum = false;
    g.lastSpawnPoint = null;
    g.pendingSpecial = false;
    g.enemies.forEach((e) => { e.dead = true; });
    g.enemies = [];
    g.ultFreeze = 0;
    if (g.ultWhale) g.ultWhale = null;
    clearTransientEffects();
    // 换图后主角回到安全出生点，避免卡进新地图的障碍物
    g.player.x = PLAYER_START.x;
    g.player.y = PLAYER_START.y;
    g.player.hpBarTimer = 2.0; g.player.lastHpShown = g.player.hp;
    g.player.speedPadTimer = 0;
    g.player.speedPadDx = 0;
    g.player.speedPadDy = 0;
    resolveObstacleCollision(g.player, g.player.radius, g.arena.obstacles, activeBounds);
    const plan = g.wavePlan;
    let bannerText = `WAVE ${waveNumber}`;
    let bannerSub = 'POP THE TOYS!';
    let bannerColor = PALETTE.y;
    if (plan.kind === 'frenzy') {
      bannerText = plan.chaos ? 'CHAOS FRENZY!' : 'FRENZY!';
      bannerSub = plan.chaos && g.chaosRule ? `混沌规则：${g.chaosRule.name} · ${g.chaosRule.desc}` : 'RARE CARDS UP AFTER CLEAR';
      bannerColor = plan.chaos ? '#FF8A3D' : PALETTE.x;
      audio.sfx('frenzy_start');
      audio.setBgm('frenzy');
    } else if (plan.kind === 'boss') {
      bannerText = 'BOSS WAVE!';
      bannerSub = 'BEAT IT FOR LUCK +2 & ANGEL/DEMON CARD';
      bannerColor = PALETTE.q;
      audio.sfx('boss_start_sfx');
      audio.setBgm('boss');
    } else {
      audio.setBgm('normal');
    }
    g.banner = { text: bannerText, sub: bannerSub, life: 2.0, maxLife: 2.0, color: bannerColor };
    updateHud();
  }

  function finishWave() {
    if (!g || g.phase !== 'playing') return;
    const plan = g.wavePlan;
    // 清场即清空残留伤害数字/飘字，避免换图后旧数字停在地图上
    g.damageTexts.forEach((d) => { d.active = false; d.text = ''; d.life = 0; });
    if (g.gumZones) g.gumZones.length = 0;
    g.player.burstQueue = [];
    g.player.burstTimer = 0;
    if (plan.luckReward) {
      g.luck += plan.luckReward;
      if (g.waveKind === 'frenzy') {
        audio.sfx('frenzy_clear');
        addFloat(WORLD_W / 2, 62, 'LUCK UP!', '#FFD15C', 1, 1.1);
      } else if (g.waveKind === 'boss') {
        addFloat(WORLD_W / 2, 62, 'BOSS DOWN! LUCK +2', '#FFD15C', 1, 1.1);
      }
    } else {
      audio.sfx('wave_clear');
    }
    g.stats.score += 15 * g.wave;
    if (g.noHitWave) {
      const bonusNeed = g.player.chargeNeed || 8;
      const bonus = Math.min(3, Math.max(0, bonusNeed - g.player.charge));
      if (bonus > 0) g.player.charge += bonus * 0.5;
      g.stats.score += 20 * g.wave;
      addFloat(WORLD_W / 2, 78, '无伤通关 · 额外布丁!', '#7BE0B8', 1, 1.1);
    }
    g.vacuum = true;
    g.waveClearDelay = 0;
    g.portal = { x: PORTAL.x, y: PORTAL.y, radius: PORTAL.radius, active: false, age: 0 };
    g.phase = 'portal';
    g.enemyBullets.forEach((b) => { b.active = false; });
    g.blasts = [];
    g.zaps = [];
    g.fireBombs = [];
    g.reactions = [];
    // 清场瞬间残留的玩家子弹进入短寿命尾段，在 portal 阶段继续飞行并自然消失
    g.bullets.forEach((b) => { if (b.active) { b.life = Math.min(b.life, 0.45); b.maxLife = Math.min(b.maxLife || 0.45, 0.45); b.pierceLeft = 0; b.bounceLeft = 0; } });
    audio.sfx('portal_open', { throttle: 120 });
    addRing(PORTAL.x, PORTAL.y, 30, 's', 0.4);
    // Boss 额外奖励：先弹天使 / 恶魔二选一；普通充能满后的补给卡由拾取布丁触发
    if (g.pendingSpecial) {
      openSpecialModal();
    }
    updateHud();
  }

  function advanceThroughPortal() {
    if (!g || g.phase !== 'portal' || !g.portal || !g.portal.active) return false;
    audio.sfx('portal_enter');
    const nextWave = g.wave + 1;
    startWave(nextWave);
    g.phase = 'playing';
    g.player.invuln = Math.max(g.player.invuln, 0.7);
    audio.unlock();
    audio.setActive(true);
    ensureLoop();
    updateHud();
    return true;
  }

  function skipWaveForTest() {
    if (!g || g.phase !== 'playing') return false;
    g.enemies.forEach((e) => { e.dead = true; });
    g.enemies = [];
    g.enemyBullets.forEach((b) => { b.active = false; });
    g.boss = null;
    g.waveSpawnIndex = g.wavePlan ? g.wavePlan.spawns.length : 0;
    g.waveTime = 99;
    finishWave();
    return true;
  }

  /* ---------------------------- Shooting --------------------------------- */

  function startReload() {
    const p = g.player;
    if (p.reloadTimer > 0 || p.ammo >= p.magazine) return false;
    p.reloadTimer = p.stats.reloadTime;
    p.reloadTotal = p.stats.reloadTime;
    audio.sfx('reload');
    return true;
  }

  function spawnBullet(p, angle, along, perp, damage, stats) {
    const b = alloc(g.bullets);
    if (!b) return null;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // along = 沿准星前后偏移（二连发的一前一后），perp = 垂直准星的左右偏移（双排子弹的平行两排）
    b.x = p.x + cos * (8 + along) - sin * perp;
    b.y = p.y + sin * (8 + along) + cos * perp;
    b.prevX = b.x; b.prevY = b.y;
    b.vx = cos * stats.bulletSpeed;
    b.vy = sin * stats.bulletSpeed;
    b.life = stats.bulletLife;
    b.maxLife = stats.bulletLife;
    b.damage = damage;
    b.baseDamage = damage;
    b.radius = stats.bulletRadius || 1.6;
    b.pierceLeft = stats.pierce || 0;
    b.bounceLeft = stats.bounce || 0;
    b.color = stats.bulletColor || 'i';
    b.kind = stats.projectile || 'bullet';
    b.pierceObstacle = Boolean(stats.pierceObstacle);
    b.slowRadius = stats.slowRadius || 0;
    b.slowTime = stats.slowTime || 0;
    b.slowMult = stats.slowMult || 1;
    b.homing = stats.homing || 0;
    b.knockback = stats.knockback || 0;
    b.explodeChance = stats.explodeChance || 0;
    b.laserSplash = Boolean(stats.laserSplash);
    b.gumBurstRatio = stats.gumBurstRatio || 0;
    b.speed = stats.bulletSpeed;
    b.hitIds.length = 0;
    return b;
  }

  function emitShotVolley(p, brIndex, stats, base, fanSpan, shotDamage) {
    const train = Math.max(1, Math.round(stats.bulletCount || 1));
    const rows = Math.max(1, Math.round(stats.rowCount || 1));
    const pellets = Math.max(1, Math.round(stats.pellets || 1));
    const burstAlong = brIndex * 4;
    for (let r = 0; r < rows; r += 1) {
      const perp = (r - (rows - 1) / 2) * 4;
      for (let t = 0; t < train; t += 1) {
        const along = 3 - t * 5 + burstAlong;
        for (let k = 0; k < pellets; k += 1) {
          let angle = base;
          if (pellets > 1) {
            angle += (k / (pellets - 1) - 0.5) * fanSpan + (g.rng() - 0.5) * stats.spread * 0.25;
          } else {
            angle += (g.rng() - 0.5) * 2 * stats.spread;
          }
          spawnBullet(p, angle, along, perp, shotDamage, stats);
        }
      }
    }
    const muzzleX = p.x + Math.cos(base) * 11;
    const muzzleY = p.y + Math.sin(base) * 11;
    spawnParticles(muzzleX, muzzleY, 3, [stats.bulletColor || 'y', 'w'], 36, { vx: Math.cos(base) * 20, vy: Math.sin(base) * 20 });
  }

  function shoot() {
    const p = g.player;
    const stats = p.stats;
    const buff = g.ultBuffTimer > 0;
    const weak = g.ultWeakTimer > 0;
    const pellets = Math.max(1, Math.round(stats.pellets || 1));
    const burst = Math.max(1, Math.round(stats.burst || 1));
    const base = p.aimAngle;
    const fanSpan = pellets > 1 ? Math.min(0.7, stats.spread * 3) : stats.spread;
    const shotDamage = stats.damage * (buff ? 1.25 : 1);
    const shotInterval = stats.fireInterval / (buff ? 1.4 : 1) / (weak ? 0.85 : 1);
    emitShotVolley(p, 0, stats, base, fanSpan, shotDamage);
    // 双响 / 太妃糖三连：后续子弹进入延迟队列，每发间隔 0.09s；整轮只消耗 1 发弹药
    if (burst > 1) {
      p.burstQueue = [];
      for (let b = 1; b < burst; b += 1) p.burstQueue.push(b);
      p.burstTimer = 0.09;
    }
    // 羁绊：每第 N 发免费追加 1 颗糖豆
    if (stats.bondFreeShotEvery > 0) {
      p.bondShotCounter = (p.bondShotCounter || 0) + 1;
      if (p.bondShotCounter >= stats.bondFreeShotEvery) {
        p.bondShotCounter = 0;
        spawnBullet(p, base, 0, 0, shotDamage * 0.8, stats);
      }
    }
    p.ammo -= 1;
    p.fireTimer = shotInterval;
    p.fireAnim = 0.09;
    g.stats.shots += 1;
    const weapon = WEAPONS[p.weaponId] || WEAPONS.peashooter;
    audio.sfx(weapon.sfx || 'shoot_pistol', { pitch: 0.94 + g.rng() * 0.12, throttle: 18 });
    if (p.ammo <= 0) startReload();
  }

  function updateBurstQueue(dt) {
    const p = g.player;
    if (!p.burstQueue || !p.burstQueue.length) return;
    p.burstTimer -= dt;
    while (p.burstTimer <= 0 && p.burstQueue.length) {
      const br = p.burstQueue.shift();
      const stats = p.stats;
      const buff = g.ultBuffTimer > 0;
      const weak = g.ultWeakTimer > 0;
      const pellets = Math.max(1, Math.round(stats.pellets || 1));
      const fanSpan = pellets > 1 ? Math.min(0.7, stats.spread * 3) : stats.spread;
      const shotDamage = stats.damage * (buff ? 1.25 : 1) * (weak ? 0.85 : 1);
      emitShotVolley(p, br, stats, p.aimAngle, fanSpan, shotDamage);
      const weapon = WEAPONS[p.weaponId] || WEAPONS.peashooter;
      audio.sfx(weapon.sfx || 'shoot_pistol', { pitch: 0.98 + g.rng() * 0.1, throttle: 24 });
      if (!p.burstQueue.length) break;
      p.burstTimer += 0.09;
    }
  }

  function requestSkill() {
    if (!g || g.phase !== 'playing') return;
    const p = g.player;
    if (p.charge < SKILL.cost) {
      audio.sfx('deny', { throttle: 120 });
      el.skillBtn.classList.remove('is-denied');
      void el.skillBtn.offsetWidth;
      el.skillBtn.classList.add('is-denied');
      return;
    }
    const b = alloc(g.bigBubbles);
    if (!b) return;
    p.charge = 0;
    p.chargeReadyPlayed = false;
    p.fireAnim = 0.12;
    g.stats.shots += 1;
    b.x = p.x + Math.cos(p.aimAngle) * 11;
    b.y = p.y + Math.sin(p.aimAngle) * 11;
    b.vx = Math.cos(p.aimAngle) * SKILL.speed;
    b.vy = Math.sin(p.aimAngle) * SKILL.speed;
    b.life = SKILL.life;
    b.radius = SKILL.radiusProjectile;
    audio.sfx('skill_launch');
    addRing(b.x, b.y, 12, 's', 0.2);
  }

  function explodeBubble(b) {
    if (!b.active) return;
    b.active = false;
    const cx = b.x;
    const cy = b.y;
    addRing(cx, cy, SKILL.radius, 's', 0.3);
    addRing(cx, cy, SKILL.radius * 0.7, 'w', 0.24);
    spawnParticles(cx, cy, 16, ['s', 'b', 'w', 'h'], 90);
    audio.sfx('skill_pop');
    addShake(4);
    const list = g.enemies.slice();
    for (const e of list) {
      if (e.dead) continue;
      if (Math.hypot(e.x - cx, e.y - cy) <= SKILL.radius + e.radius) {
        damageEnemy(e, SKILL.damage, { x: e.x, y: e.y - e.radius, weak: false, source: 'skill' });
      }
    }
  }

  // 巨型泡泡糖：命中/撞墙/超时统一安全爆开，生成减速黏胶区并造成较低的泡泡范围伤害
  function gumBurst(b) {
    if (!b || !b.active) return;
    const cx = b.x; const cy = b.y;
    b.active = false;
    const radius = Math.max(14, Number(b.slowRadius) || 20);
    const time = Math.max(0.5, Number(b.slowTime) || 2.5);
    const mult = Math.min(0.95, Math.max(0.15, Number(b.slowMult) || 0.58));
    const ratio = Math.max(0, Number(b.gumBurstRatio) || 0.35);
    const aoeDmg = Math.max(1, Math.round((Number(b.damage) || Number(b.baseDamage) || 1) * ratio));
    addRing(cx, cy, radius, 'p', 0.26);
    addRing(cx, cy, Math.round(radius * 0.55), 'w', 0.2);
    spawnParticles(cx, cy, 12, ['p', 'h', 'w', 's'], 62);
    audio.sfx('skill_pop', { throttle: 70, pitch: 1.15 });
    if (!Array.isArray(g.gumZones)) g.gumZones = [];
    if (g.gumZones.length >= 16) g.gumZones.shift();
    g.gumZones.push({ x: cx, y: cy, radius, life: time, maxLife: time, mult });
    for (const e of g.enemies.slice()) {
      if (e.dead) continue;
      if (e.type === 'clown' && e.state === 'phase') continue;
      if (Math.hypot(e.x - cx, e.y - cy) <= radius + e.radius) {
        damageEnemy(e, aoeDmg, { x: e.x, y: e.y, weak: false, source: 'gum-burst', noBurst: true });
        if (!e.dead) applySlow(e, time, mult);
      }
    }
  }

  function pushReaction(type, x, y, text, color) {
    if (!Array.isArray(g.reactions)) g.reactions = [];
    if (g.reactions.length >= 24) g.reactions.shift();
    g.reactions.push({ type, x, y, life: 0.8, maxLife: 0.8 });
    addFloat(x, y - 10, text, color, 1, 0.7);
    recordCodexOnce('elements', type);
  }

  function triggerBurnReaction(e, stats) {
    if (!e || (e.poisonTime || 0) <= 0) return false;
    const st = stats || g.player.stats || {};
    const remaining = Math.max(1, (e.poisonDps || 0) * (e.poisonTime || 0));
    const bonus = 1 + 0.2 * (st.elementHarmony || 0);
    const burstDmg = Math.max(1, Math.round(remaining * 0.5 * bonus));
    const splashDmg = Math.max(1, Math.round(burstDmg * 0.6));
    const x = e.x;
    const y = e.y;
    const id = e.id;
    const radius = 26;
    e.poisonTime = 0; e.poisonDps = 0; e.poisonTick = 0;
    e.reactionCd = ELEMENT_ICD.reaction;
    pushReaction('burn', x, y - 8, '爆燃!', '#FF8A3D');
    addRing(x, y, radius, 'x', 0.3);
    addRing(x, y, Math.round(radius * 0.55), 'y', 0.22);
    spawnParticles(x, y, 16, ['x', 'y', 'p', 'w'], 92);
    audio.sfx('mouse_boom', { throttle: 80, pitch: 1.2 });
    if (!e.dead) damageEnemy(e, burstDmg, { x, y, weak: false, source: 'reaction-burn', noBurst: true });
    for (const o of g.enemies.slice()) {
      if (o.dead || o.id === id) continue;
      if (o.type === 'clown' && o.state === 'phase') continue;
      if (Math.hypot(o.x - x, o.y - y) <= radius + o.radius) {
        damageEnemy(o, splashDmg, { x: o.x, y: o.y, weak: false, source: 'reaction-burn-splash', noBurst: true });
      }
    }
    return true;
  }

  // 元素子弹：酸毒持续伤害 / 雷链 / 冰霜减速冻结 / 火焰印记延迟爆炸
  // 每种元素效果都带独立内置 CD；同一敌人 0.5 秒内最多触发一次元素反应，防止无限冻结/无限爆炸。
  function applyBulletElements(e, dmgBase, b) {
    if (!e || !g.player) return;
    const st = g.player.stats || {};
    const power = Math.max(1, Number(st.elementPower) || 1);
    const base = Math.max(1, Number(dmgBase) || 1);
    if (st.poisonLevel > 0 && !e.dead && (e.poisonCd || 0) <= 0) {
      e.poisonCd = ELEMENT_ICD.poison;
      recordCodexOnce('elements', 'toxic');
      const dps = Math.max(1, base * (0.12 + 0.05 * (st.poisonLevel - 1)) * power);
      e.poisonTime = Math.max(e.poisonTime || 0, 3);
      e.poisonDps = Math.max(e.poisonDps || 0, dps);
      if (!(e.poisonTick > 0)) e.poisonTick = 0.5;
      spawnParticles(e.x, e.y - 4, 3, ['i', 'h'], 30);
    }
    if (st.thunderLevel > 0 && (e.thunderCd || 0) <= 0) {
      e.thunderCd = ELEMENT_ICD.thunder;
      recordCodexOnce('elements', 'zap');
      let brittle = false;
      if ((e.reactionCd || 0) <= 0 && ((e.freezeTimer || 0) > 0 || (e.iceSlowTimer || 0) > 0)) {
        brittle = true;
        e.reactionCd = ELEMENT_ICD.reaction;
        e.vulnTimer = Math.max(e.vulnTimer || 0, 2);
        e.vulnMult = 1.15;
        pushReaction('brittle', e.x, e.y - 8, '脆化!', '#6ECBFF');
        addRing(e.x, e.y, e.radius + 8, 's', 0.25);
      }
      const maxJumps = (st.thunderLevel >= 2 ? 4 : 2) + (brittle ? 1 : 0);
      const ratio = (0.4 + 0.08 * (st.thunderLevel - 1)) * power;
      const hit = new Set([e.id]);
      let src = e;
      for (let k = 0; k < maxJumps; k += 1) {
        let next = null; let best = 74;
        for (const o of g.enemies) {
          if (o.dead || hit.has(o.id)) continue;
          if (o.type === 'clown' && o.state === 'phase') continue;
          const d = Math.hypot(o.x - src.x, o.y - src.y);
          if (d <= best + o.radius * 0.5) { best = d; next = o; }
        }
        if (!next) break;
        hit.add(next.id);
        if (!Array.isArray(g.zaps)) g.zaps = [];
        g.zaps.push({ x1: src.x, y1: src.y, x2: next.x, y2: next.y, life: 0.2, maxLife: 0.2, seed: g.rng(), brittle });
        damageEnemy(next, Math.max(1, base * ratio), { x: next.x, y: next.y, weak: false, source: 'chain', noBurst: true });
        src = next;
      }
      if (hit.size > 1) {
        audio.sfx('skill_pop', { throttle: 70, pitch: 1.3 });
        spawnParticles(e.x, e.y, 4, ['y', 's', 'w'], 55);
      }
    }
    if (st.iceLevel > 0 && !e.dead && (e.iceHitCd || 0) <= 0) {
      e.iceHitCd = ELEMENT_ICD.ice;
      recordCodexOnce('elements', 'frost');
      const hitsNeeded = st.iceLevel >= 2 ? 2 : 3;
      applySlow(e, 2.2, st.iceLevel >= 2 ? 0.55 : 0.62);
      e.iceSlowTimer = Math.max(e.iceSlowTimer || 0, 2.2);
      if ((e.freezeLock || 0) <= 0) {
        e.iceStacks = (e.iceStacks || 0) + 1;
        if (e.iceStacks >= hitsNeeded) {
          e.iceStacks = 0;
          const freeze = (e.type === 'boss' ? (st.iceLevel >= 2 ? 0.8 : 0.6) : (st.iceLevel >= 2 ? 1.4 : 1.2)) * (1 + 0.15 * (power - 1));
          e.freezeTimer = Math.max(e.freezeTimer || 0, freeze);
          e.freezeLock = Math.max(e.freezeLock || 0, freeze + (e.type === 'boss' ? ELEMENT_ICD.bossFreezeLock : ELEMENT_ICD.freezeLock));
          addRing(e.x, e.y, e.radius + 4, 's', 0.25);
          spawnParticles(e.x, e.y, 6, ['s', 'b', 'w'], 42);
          audio.sfx('armor_break', { throttle: 90, pitch: 1.35 });
        }
      }
    }
    if (st.fireLevel > 0 && !e.dead && (e.fireHitCd || 0) <= 0 && (e.fireLock || 0) <= 0) {
      e.fireHitCd = ELEMENT_ICD.fire;
      recordCodexOnce('elements', 'blaze');
      const pending = Array.isArray(g.fireBombs) && g.fireBombs.some((fb) => fb.targetId === e.id);
      if (!pending) {
        e.fireMarks = (e.fireMarks || 0) + 1;
        const marksNeeded = st.fireKindling ? 2 : 3;
        if (e.fireMarks >= marksNeeded) {
          e.fireMarks = 0;
          if (!Array.isArray(g.fireBombs)) g.fireBombs = [];
          const radius = 30 + 6 * (st.fireLevel - 1);
          const blastDmg = Math.max(1, base * (0.55 + 0.2 * (st.fireLevel - 1)) * power);
          g.fireBombs.push({ targetId: e.id, x: e.x, y: e.y, timer: 0.6, maxTimer: 0.6, radius, damage: blastDmg });
          e.fireLock = ELEMENT_ICD.fireLock;
          addFloat(e.x, e.y - e.radius - 8, 'FUSE!', '#FF8A3D', 1, 0.55);
          audio.sfx('charge_ready', { throttle: 90, pitch: 1.4 });
        }
      }
    }
  }

  function updateFireBombs(dt) {
    if (!g || !g.fireBombs || !g.fireBombs.length) return;
    const st = g.player.stats || {};
    for (let i = g.fireBombs.length - 1; i >= 0; i -= 1) {
      const b = g.fireBombs[i];
      b.timer -= dt;
      const target = g.enemies.find((e) => e.id === b.targetId && !e.dead);
      if (target) { b.x = target.x; b.y = target.y; }
      if (b.timer <= 0) {
        g.fireBombs.splice(i, 1);
        addRing(b.x, b.y, b.radius, 'x', 0.3);
        addRing(b.x, b.y, Math.round(b.radius * 0.6), 'y', 0.24);
        spawnParticles(b.x, b.y, 16, ['x', 'p', 'y', 'w'], 95);
        addShake(4);
        audio.sfx('mouse_boom', { throttle: 80, pitch: 1.15 });
        for (const e of g.enemies.slice()) {
          if (e.dead) continue;
          if (e.type === 'clown' && e.state === 'phase') continue;
          if (Math.hypot(e.x - b.x, e.y - b.y) > b.radius + e.radius) continue;
          let dmg = b.damage;
          let reaction = '';
          if ((e.reactionCd || 0) <= 0) {
            if ((e.freezeTimer || 0) > 0) {
              dmg *= 1.5;
              e.freezeTimer = 0;
              reaction = 'melt';
            } else if ((e.iceSlowTimer || 0) > 0) {
              dmg *= 1.25;
              reaction = 'melt';
            } else if ((e.poisonTime || 0) > 0) {
              reaction = 'burn';
            }
            if (reaction) e.reactionCd = ELEMENT_ICD.reaction;
          }
          damageEnemy(e, dmg, { x: e.x, y: e.y, weak: false, source: 'fire-burst', noBurst: true });
          if (reaction === 'melt') {
            pushReaction('melt', e.x, e.y - 8, '融化!', '#FFD15C');
            addRing(e.x, e.y, Math.round(e.radius + 10), 'y', 0.28);
            spawnParticles(e.x, e.y, 10, ['y', 's', 'w'], 76);
            audio.sfx('skill_pop', { throttle: 90, pitch: 1.45 });
          } else if (reaction === 'burn') {
            triggerBurnReaction(e, st);
          }
        }
      }
    }
  }

  function updateReactions(dt) {
    if (!g || !Array.isArray(g.reactions) || !g.reactions.length) return;
    for (const r of g.reactions) r.life -= dt;
    g.reactions = g.reactions.filter((r) => r.life > 0);
  }

  function updateZaps(dt) {
    if (!g || !g.zaps || !g.zaps.length) return;
    for (const z of g.zaps) z.life -= dt;
    g.zaps = g.zaps.filter((z) => z.life > 0);
  }

  function updateGumZones(dt) {
    if (!g.gumZones || !g.gumZones.length) return;
    for (const z of g.gumZones) {
      z.life -= dt;
      if (z.life <= 0) continue;
      for (const e of g.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) applySlow(e, 0.25, z.mult);
      }
    }
    g.gumZones = g.gumZones.filter((z) => z.life > 0);
  }

  /* ---------------------------- Damage ----------------------------------- */

function applySlow(e, time, mult) {
    e.slowTimer = Math.max(e.slowTimer || 0, time);
    e.slowMult = Math.min(e.slowMult || 1, mult);
  }

  function addUltEnergy(e) {
    if (!g || g.phase !== 'playing' || g.ultCooldown > 0) return;
    const def = ENEMY_TYPES[e.type];
    const gain = def && def.boss ? ULT_ENERGY_PER_KILL.boss : (e.elite ? ULT_ENERGY_PER_KILL.elite : ULT_ENERGY_PER_KILL.normal);
    const ult = ULTS[g.ultId] || ULTS['sugar-overload'];
    g.ultEnergy = Math.min(ult.energyMax, g.ultEnergy + gain);
    if (g.ultEnergy >= ult.energyMax && !g.ultReadyPlayed) {
      g.ultReadyPlayed = true;
      addFloat(g.player.x, g.player.y - 20, 'ULT READY!', '#FFF3B0', 1, 1.0);
      audio.sfx('charge_ready', { throttle: 200 });
    }
  }

  function damageEnemy(e, amount, opts = {}) {
    if (!e || e.dead || (g.phase !== 'playing' && g.phase !== 'portal' && g.phase !== 'card')) return;
    if (e.type === 'clown' && e.state === 'phase') return;
    const def = ENEMY_TYPES[e.type];
    let dmg = Number(amount) || 0;
    if ('armor' in opts && opts.armor) dmg *= opts.armor;
    if (e.shieldTimer > 0 && opts.source !== 'burst') dmg *= 0.6;
    const weak = Boolean(opts.weak);
    if (e.affixes && e.affixes.includes('thick-hide') && !weak) dmg *= 0.86;
    if ((e.vulnTimer || 0) > 0) dmg *= (e.vulnMult || 1.15);
    dmg = Math.max(1, Math.round(dmg));
    // Boss 糖壳护盾优先吸收伤害
    if (e.bossShield > 0) {
      const absorb = Math.min(e.bossShield, dmg);
      e.bossShield -= absorb;
      dmg -= absorb;
      addFloat(e.x, e.y - e.radius - 8, `SHIELD ${absorb}`, '#6ECBFF', 1, 0.6);
      spawnParticles(e.x, e.y - 4, 5, ['s', 'w', 'b'], 60);
      if (e.bossShield <= 0) {
        audio.sfx('shield_break', { throttle: 50 });
        addRing(e.x, e.y, 28, 's', 0.3);
      }
      if (dmg <= 0) {
        g.stats.hits += 1;
        e.hitFlash = 0.1;
        e.lastHitTime = g.time;
        audio.sfx('hit', { throttle: 35 });
        return;
      }
    }
    e.hp -= dmg;
    e.hitFlash = 0.1;
    e.lastHitTime = g.time;
    g.stats.hits += 1;
    if (weak) g.stats.crits += 1;
    const col = weak ? '#FF8A3D' : '#FFE066';
    if (g.damageDisplayMode !== 'off') {
      addFloat(e.x + (g.rng() - 0.5) * 6, e.y - e.radius - 4, String(dmg), col, weak && g.damageDisplayMode === 'full' ? 2 : 1);
    }
    spawnParticles(opts.x ?? e.x, opts.y ?? e.y, weak ? 8 : 5, weak ? ['y', 'x', 'w', 'p'] : ['f', 'y', 'h', 'w'], weak ? 85 : 55);
    // 固定敌人、障碍物绑定敌人、Boss 默认不吃普通击退；鲸鱼大招 forceKnock 可推普通怪与 Boss（Boss 减半），
    // 固定炮台只结算伤害不位移，避免被推进障碍物后永远打不到
    const knockRequested = Boolean(opts.knockX || opts.knockY);
    const canKnock = opts.forceKnock
      ? (!def.static && !def.obstacleBound)
      : (!def.static && !def.obstacleBound && !def.boss);
    if (knockRequested && canKnock) {
      const km = opts.forceKnock && def.boss ? 0.35 : 1;
      const nx = clamp(e.x + (opts.knockX || 0) * km, activeBounds.left + e.radius, activeBounds.right - e.radius);
      const ny = clamp(e.y + (opts.knockY || 0) * km, activeBounds.top + e.radius, activeBounds.bottom - e.radius);
      e.x = nx; e.y = ny;
      // 强制击退也照样做障碍修正，不能把人直接塞进障碍物里
      resolveObstacleCollision(e, e.radius, g.arena.obstacles, activeBounds);
    }
    // Boss 词缀：荆棘，受击向四周弹射糖弹
    if (e.type === 'boss' && e.affixes && e.affixes.includes('thorn') && g.time >= (e.affixThornCd || 0)) {
      e.affixThornCd = g.time + 1.1;
      for (let i = 0; i < 6; i += 1) {
        const eb = alloc(g.enemyBullets);
        if (!eb) break;
        const ang = (i / 6) * Math.PI * 2 + g.time;
        eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(ang) * 78; eb.vy = Math.sin(ang) * 78;
        eb.radius = 3; eb.life = 1.6; eb.damage = 8 * e.damageMult; eb.kind = 'drop'; eb.overObstacle = false;
      }
    }
    if (weak) {
      audio.sfx('crit', { throttle: 40 });
      addShake(1.5);
      const pStats = g.player.stats;
      if (pStats.critBurst > 0 && !opts.noBurst) {
        const bx = e.x;
        const by = e.y;
        addRing(bx, by, 26, 'y', 0.24);
        spawnParticles(bx, by, 10, ['y', 'p', 'w'], 90);
        audio.sfx('skill_pop', { throttle: 90, pitch: 1.2 });
        for (const other of g.enemies.slice()) {
          if (other === e || other.dead) continue;
          if (Math.hypot(other.x - bx, other.y - by) <= 24 + other.radius) {
            damageEnemy(other, dmg * pStats.critBurst, { x: other.x, y: other.y, weak: false, source: 'burst', noBurst: true });
          }
        }
      }
    } else {
      audio.sfx('hit', { throttle: 35, pitch: 0.95 + g.rng() * 0.1 });
    }
    if (e.hp <= 0) killEnemy(e, opts);
  }

  function killEnemy(e, opts = {}) {
    if (!e || e.dead) return;
    const def = ENEMY_TYPES[e.type];
    // 回魂木偶：第一次被击败会原地复活一次
    if (def.reviveCount && !e.revived) {
      e.revived = true;
      e.hp = Math.max(1, Math.round(e.maxHp * (def.reviveHp || 0.5)));
      e.state = 'reviving';
      e.timer = def.reviveDelay || 1.5;
      e.invuln = (def.reviveDelay || 1.5) + 0.1;
      e.hitFlash = 0;
      addFloat(e.x, e.y - e.radius - 8, 'REVIVE!', '#B07CE8', 2, 0.9);
      addRing(e.x, e.y, 20, 'u', 0.35);
      spawnParticles(e.x, e.y, 12, ['u', 'f', 'w'], 75);
      audio.sfx('mummy_revive', { throttle: 100 });
      return;
    }
    e.dead = true;
    g.stats.kills += 1;
    g.stats.score += e.score;
    g.combo = (g.combo || 0) + 1;
    g.comboTimer = 2.6;
    g.comboMax = Math.max(g.comboMax || 0, g.combo);
    if (g.combo >= 5) g.stats.score += Math.floor(g.combo / 5) * 2;
    addFloat(e.x, e.y - e.radius - 8, `+${e.score}`, '#FFD15C', 1, 0.75);
    spawnParticles(e.x, e.y, e.type === 'boss' ? 34 : 9, e.elite ? ['y', 'a', 'w'] : ['f', 'q', 'y', 'h', 'w'], e.type === 'boss' ? 140 : 80);
    audio.sfx('kill', { throttle: 35 });
    addUltEnergy(e);
    const pStats = g.player.stats;
    if (pStats.healOnKill > 0 && g.player.hp > 0) {
      g.player.hp = Math.min(g.player.maxHp, g.player.hp + g.player.maxHp * pStats.healOnKill);
    }
    // 小丑怪：死亡延迟爆炸
    if (e.type === 'clown' && !e.clownBomb) {
      e.clownBomb = true;
      g.blasts.push({ x: e.x, y: e.y, radius: def.explodeRadius || 32, damage: (def.explodeDamage || 15) * e.damageMult, timer: def.explodeWind || 0.75, maxTimer: def.explodeWind || 0.75 });
      addFloat(e.x, e.y - 14, 'CLOWN BOOM!', '#FF8FA8', 1, 0.8);
    }
    if (e.type === 'slime' && !e.splitDone) {
      e.splitDone = true;
      audio.sfx('slime_split', { throttle: 60 });
      for (let i = 0; i < def.splitCount; i += 1) {
        const ang = (i / def.splitCount) * Math.PI * 2 + g.rng();
        const mini = spawnEnemy('slimelet', e.x + Math.cos(ang) * 7, e.y + Math.sin(ang) * 7, {
          scale: g.wavePlan ? g.wavePlan.scale : waveScale(1),
          elite: false, hpMult: 0.9
        });
        if (mini) mini.invuln = 0.15;
      }
    }
    if (e.type === 'boss') {
      g.stats.bossKills += 1;
      g.pendingSpecial = true;
      g.boss = null;
      addShake(6);
      addRing(e.x, e.y, 70, 'y', 0.5);
      spawnParticles(e.x, e.y, 30, ['y', 'p', 'q', 'w'], 140);
      const rest = g.enemies.slice();
      for (const other of rest) {
        if (other !== e && !other.dead) {
          other.dead = true;
          spawnParticles(other.x, other.y, 6, ['f', 'w'], 60);
          g.stats.kills += 1;
          g.stats.score += other.score;
        }
      }
      g.enemies = g.enemies.filter((x) => x === e);
      g.waveSpawnIndex = g.wavePlan ? g.wavePlan.spawns.length : 0;
    }
    // 掉落：主要掉充能布丁，低概率追加道具
    if (e.type === 'boss') {
      for (let i = 0; i < 10; i += 1) spawnPickup('pudding', e.x + (g.rng() - 0.5) * 38, e.y + (g.rng() - 0.5) * 28);
    } else if (e.type === 'slimelet') {
      if (g.rng() < 0.35) spawnPickup('pudding', e.x + (g.rng() - 0.5) * 8, e.y + (g.rng() - 0.5) * 8);
    } else {
      const pudCount = e.elite ? 2 : 1;
      for (let i = 0; i < pudCount; i += 1) spawnPickup('pudding', e.x + (g.rng() - 0.5) * 10, e.y + (g.rng() - 0.5) * 10);
    }
    if (e.type !== 'boss') {
      const bonusChance = (e.elite ? 0.4 : 0.12) + (pStats.bondLuckDrop ? 0.1 : 0);
      if (g.rng() < bonusChance) {
        const roll = g.rng();
        const kind = roll < 0.4 ? 'strawberry' : (roll < 0.75 ? 'candy' : 'shield');
        spawnPickup(kind, e.x + (g.rng() - 0.5) * 12, e.y + (g.rng() - 0.5) * 12);
      }
    }
  }

  function spawnPickup(kind, x, y) {
    if (!PICKUP_META[kind]) return null;
    const p = alloc(g.pickups);
    if (!p) return null;
    p.kind = kind;
    p.x = clamp(x, activeBounds.left + 6, activeBounds.right - 6);
    p.y = clamp(y, activeBounds.top + 6, activeBounds.bottom - 6);
    const cam = g.camera;
    if (cam && (cam.w < activeWorldW || cam.h < activeWorldH)) {
      // 移动端镜头更窄时把掉落收束在当前视口内，避免拾取物落在屏幕外死角
      const lx = Math.max(activeBounds.left + 6, cam.x + 8);
      const rx = Math.min(activeBounds.right - 6, cam.x + cam.w - 8);
      const ty = Math.max(activeBounds.top + 6, cam.y + 8);
      const by = Math.min(activeBounds.bottom - 6, cam.y + cam.h - 8);
      if (rx > lx) p.x = clamp(p.x, lx, rx);
      if (by > ty) p.y = clamp(p.y, ty, by);
    }
    resolveObstacleCollision(p, 5, g.arena.obstacles, activeBounds);
    p.age = 0;
    p.life = 16;
    p.vx = 0;
    p.vy = 0;
    return p;
  }

  function hurtPlayer(rawDamage, opts = {}) {
    if (!g || (g.phase !== 'playing' && g.phase !== 'portal' && !opts.ignorePhase)) return false;
    const p = g.player;
    if (!opts.ignoreInvuln && p.invuln > 0) return false;
    if (p.hp <= 0) return false;
    const dmg = Math.max(1, Math.round(rawDamage * (p.stats.damageTakenMult || 1)));
    if (p.shieldTimer > 0) {
      p.shieldTimer = 0;
      p.invuln = Math.max(p.invuln, 0.35);
      p.hurtFlash = 0.16;
      p.hpBarTimer = Math.max(p.hpBarTimer || 0, 2.0);
      p.hpBarFlash = Math.max(p.hpBarFlash || 0, 0.22);
      p.lastHpShown = p.hp;
      addShake(3);
      audio.sfx('shield_break');
      addFloat(p.x, p.y - 14, 'SHIELD BREAK', '#C8F0FF', 1, 0.8);
      spawnParticles(p.x, p.y, 10, ['s', 'w', 'b'], 80);
      addRing(p.x, p.y, 16, 's', 0.25);
      // 硬糖防线 4 件：护盾破碎释放糖霜冲击波
      if (p.stats.bondShieldNova) {
        addRing(p.x, p.y, 44, 's', 0.35);
        addShake(3);
        audio.sfx('skill_pop', { throttle: 80 });
        for (const e of g.enemies.slice()) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= 46 + e.radius) {
            const nx = (e.x - p.x) / (d || 1);
            const ny = (e.y - p.y) / (d || 1);
            damageEnemy(e, 22, { x: e.x, y: e.y, weak: false, source: 'nova', knockX: nx * 16, knockY: ny * 16 });
          }
        }
      }
      return false;
    }
    p.hp = Math.max(0, p.hp - dmg);
    p.invuln = PLAYER_BASE.invuln;
    p.hurtFlash = 0.3;
    p.hpBarTimer = 2.6; p.hpBarFlash = 0.35; p.hpBarHeal = 0; p.lastHpShown = p.hp;
    g.noHitWave = false;
    g.combo = 0;
    g.comboTimer = 0;
    addShake(7);
    audio.sfx('hurt');
    addFloat(p.x, p.y - 14, `-${dmg}`, '#FF5D6C', 2, 0.7);
    addRing(p.x, p.y, 14, 'x', 0.22);
    spawnParticles(p.x, p.y, 10, ['x', 'f', 'w'], 80);
    if (opts.sourceX !== undefined && opts.sourceY !== undefined) {
      const ang = Math.atan2(p.y - opts.sourceY, p.x - opts.sourceX);
      p.x += Math.cos(ang) * 9;
      p.y += Math.sin(ang) * 9;
      if (!p.stats.ghost) resolveObstacleCollision(p, p.radius, g.arena.obstacles, activeBounds);
    }
    // 天使·免死金牌：每局一次免疫致命伤
    if (p.hp <= 0 && p.stats.cheatDeath && !p.cheatDeathUsed) {
      p.cheatDeathUsed = true;
      p.hp = Math.max(1, Math.round(p.maxHp * 0.25));
      p.invuln = 1.2;
      addFloat(p.x, p.y - 20, 'SAVED!', '#FFF3B0', 2, 1.0);
      addRing(p.x, p.y, 30, 'y', 0.4);
      audio.sfx('angel_pick', { throttle: 100 });
      return true;
    }
    if (p.hp <= 0) endRun();
    return true;
  }

  function endRun() {
    if (!g || g.phase === 'over') return;
    g.phase = 'over';
    cancelLoop();
    audio.setBgm('');
    audio.sfx('defeat');
    const accuracy = computeAccuracy(g.stats.hits, g.stats.shots);
    const isBestScore = g.stats.score > records.bestScore;
    const isBestWave = g.wave > records.bestWave;
    if (isBestScore) records.bestScore = g.stats.score;
    if (isBestWave) records.bestWave = g.wave;
    if (g.stats.time > records.bestTime) records.bestTime = g.stats.time;
    saveRecords(records);
    g.result = {
      wave: g.wave, kind: g.waveKind, score: g.stats.score, time: g.stats.time,
      kills: g.stats.kills, hits: g.stats.hits, crits: g.stats.crits, shots: g.stats.shots,
      accuracy, pickups: g.stats.pickups, bossKills: g.stats.bossKills,
      cardsPicked: g.stats.cardsPicked, specialPicked: g.specialPicked, luck: g.luck,
      ultsUsed: g.stats.ultsUsed || 0, ultName: (ULTS[g.ultId] || ULTS['sugar-overload']).name,
      weaponId: g.player.weaponId,
      weaponName: g.player.stats.weaponName, upgradesList: describeUpgrades(g.player.upgrades),
      specialsList: describeSpecials(g.player.specials || []),
      bonds: bondStates(g.player.upgrades),
      isBestScore, isBestWave
    };
    openResultModal();
    updateHud();
    renderer.draw(g);
  }

  /* ---------------------------- Update: player --------------------------- */

  function updatePlayer(dt) {
    const p = g.player;
    const stats = p.stats;
    const arena = g.arena;
    let mx = 0;
    let my = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
    const moveStick = el.sticks.move;
    const stickRawMag = moveStick.active ? moveStick.mag : 0;
    // v7 单摇杆：径向死区 0.16 + 走/停双阈值迟滞（>0.30 进入移动停火，<0.16 才恢复自动射击）
    if (g.inputMode === 'touch') {
      if (stickRawMag > 0.30) p.moveEngaged = true;
      else if (stickRawMag < 0.16) p.moveEngaged = false;
    } else {
      p.moveEngaged = false;
    }
    if (moveStick.active && stickRawMag > 0.16) {
      const dz = 0.16;
      const scaled = (stickRawMag - dz) / (1 - dz);
      mx += (moveStick.dx / stickRawMag) * scaled;
      my += (moveStick.dy / stickRawMag) * scaled;
    }
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    // terrain modifiers
    const terrain = stats.ghost ? null : terrainAt(p.x, p.y, arena.terrains);
    let speedMult = 1;
    let convX = 0;
    let convY = 0;
    if (terrain) {
      if (terrain.kind === 'boost') speedMult *= 1.25;
      else if (terrain.kind === 'syrup') speedMult *= 0.74;
      else if (terrain.kind === 'conveyor') { convX = (terrain.dx || 0) * 34; convY = (terrain.dy || 0) * 34; }
      else if (terrain.kind === 'pad') {
        if (p.padCd <= 0) {
          let nx = mx;
          let ny = my;
          if (!Math.hypot(nx, ny)) { nx = 1; ny = 0; }
          const n = Math.hypot(nx, ny) || 1;
          p.speedPadTimer = 0.28;
          p.speedPadDx = (nx / n) * 190;
          p.speedPadDy = (ny / n) * 190;
          p.padCd = 0.55;
          audio.sfx('pad', { throttle: 100 });
          addRing(p.x, p.y, 14, 'y', 0.22);
        }
      } else if (terrain.kind === 'spike') {
        if (spikeIsActive(terrain, g.time) && p.spikeCd <= 0 && p.invuln <= 0) {
          p.spikeCd = 1.0;
          audio.sfx('spike', { throttle: 80 });
          hurtPlayer(8 + Math.floor(g.wave * 0.35));
        } else if (spikeIsActive(terrain, g.time) && p.spikeSoundCd <= 0) {
          p.spikeSoundCd = 0.8;
          audio.sfx('spike', { throttle: 120 });
        }
      }
    }
    if (p.speedBoostTimer > 0) speedMult *= 1.15;
    if (g.ultBuffTimer > 0) speedMult *= (ULTS['sugar-overload'].speed || 1.1);
    if (g.ultWeakTimer > 0) speedMult *= 0.85;
    const speed = stats.moveSpeed * speedMult;
    const beforeX = p.x;
    const beforeY = p.y;
    const padFactor = p.speedPadTimer > 0 ? Math.min(1, p.speedPadTimer / 0.28) : 0;
    p.x += (mx * speed + convX + p.speedPadDx * padFactor) * dt;
    p.y += (my * speed + convY + p.speedPadDy * padFactor) * dt;
    if (stats.ghost) {
      p.x = Math.max(activeBounds.left + p.radius, Math.min(activeBounds.right - p.radius, p.x));
      p.y = Math.max(activeBounds.top + p.radius, Math.min(activeBounds.bottom - p.radius, p.y));
    } else {
      resolveObstacleCollision(p, p.radius, arena.obstacles, activeBounds);
    }
    const moved = Math.hypot(p.x - beforeX, p.y - beforeY);
    p.moving = moved > 0.12;
    if (p.moving) {
      p.walkClock += dt;
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.3;
        p.stepToggle = 1 - p.stepToggle;
        audio.sfx('step', { throttle: 120, pitch: p.stepToggle ? 1 : 0.88 });
      }
    } else {
      p.stepTimer = Math.min(p.stepTimer, 0.12);
    }
    if (p.speedPadTimer > 0) p.speedPadTimer = Math.max(0, p.speedPadTimer - dt);
    if (p.padCd > 0) p.padCd -= dt;
    if (p.spikeCd > 0) p.spikeCd -= dt;
    if (p.spikeSoundCd > 0) p.spikeSoundCd -= dt;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    if (p.hpBarTimer > 0) p.hpBarTimer = Math.max(0, p.hpBarTimer - dt);
    if (p.hpBarFlash > 0) p.hpBarFlash = Math.max(0, p.hpBarFlash - dt);
    if (p.hpBarHeal > 0) p.hpBarHeal = Math.max(0, p.hpBarHeal - dt);
    if (p.lastHpShown === undefined) p.lastHpShown = p.hp;
    if (p.fireAnim > 0) p.fireAnim = Math.max(0, p.fireAnim - dt);
    if (p.shieldTimer > 0) { p.shieldTimer = Math.max(0, p.shieldTimer - dt); if (p.shieldTimer === 0) addFloat(p.x, p.y - 14, 'SHIELD END', '#C8F0FF', 1, 0.6); }
    // 天使·圣光壁垒：每 12 秒自动生成一层护盾
    if (stats.autoShield) {
      if (p.shieldTimer > 0) {
        p.autoShieldTimer = 0;
      } else {
        p.autoShieldTimer = (p.autoShieldTimer || 0) + dt;
        if (p.autoShieldTimer >= (stats.autoShieldInterval || 12)) {
          p.autoShieldTimer = 0;
          p.shieldTimer = stats.shieldDuration || 5;
          addFloat(p.x, p.y - 14, 'AUTO SHIELD!', '#FFF3B0', 1, 0.8);
          audio.sfx('shield_gain', { throttle: 120 });
          addRing(p.x, p.y, 16, 's', 0.25);
        }
      }
    }
    if (p.speedBoostTimer > 0) p.speedBoostTimer = Math.max(0, p.speedBoostTimer - dt);
    if (p.fireTimer > 0) p.fireTimer = Math.max(0, p.fireTimer - dt);
    updateBurstQueue(dt);

    // reload
    if (p.reloadTimer > 0) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        p.reloadTimer = 0;
        p.ammo = p.magazine;
        audio.sfx('reload_done');
      }
    }

    // aiming / auto-fire（桌面：鼠标瞄准 + 左键射击；触屏：单摇杆移动时停火，松手/回中自动锁屏内可见目标开火）
    let autoTarget = null;
    if (g.inputMode === 'touch') {
      const cam = g.camera;
      const engaged = Boolean(p.moveEngaged);
      if (!engaged) {
        const range = Math.max(150, Math.hypot(cam.w, cam.h) * 0.62);
        let bestScore = Infinity;
        for (const e of g.enemies) {
          if (e.dead) continue;
          // 只锁当前视口内可见敌人（留 2px 边缘容差），不锁屏幕外目标
          if (e.x + e.radius < cam.x + 2 || e.x - e.radius > cam.x + cam.w - 2) continue;
          if (e.y + e.radius < cam.y + 2 || e.y - e.radius > cam.y + cam.h - 2) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d > range) continue;
          if (d > 6 && !autoAimLineClear(p.x, p.y, e.x, e.y)) continue;
          let score = d;
          if (e.elite) score -= 16;
          if (e.type === 'boss') score -= 26;
          if (e.state === 'charge' || e.state === 'wind' || e.state === 'windup') score -= 8;
          if (e.id === p.autoAimTargetId) score -= 4;
          if (score < bestScore) { bestScore = score; autoTarget = e; }
        }
      }
      g.autoAim.moving = engaged;
      g.autoAim.active = Boolean(autoTarget);
      g.autoAim.targetId = autoTarget ? autoTarget.id : 0;
      g.autoAim.x = autoTarget ? autoTarget.x : 0;
      g.autoAim.y = autoTarget ? autoTarget.y : 0;
      g.autoAim.radius = autoTarget ? autoTarget.radius : 0;
      if (autoTarget) {
        p.autoAimTargetId = autoTarget.id;
        p.aimAngle = Math.atan2(autoTarget.y - p.y, autoTarget.x - p.x);
      } else {
        p.autoAimTargetId = 0;
        if (engaged && Math.hypot(mx, my) > 0.05) p.aimAngle = Math.atan2(my, mx);
      }
    } else {
      p.aimAngle = Math.atan2(g.mouse.y - p.y, g.mouse.x - p.x);
      g.autoAim.active = false;
      g.autoAim.moving = false;
      g.autoAim.targetId = 0;
    }
    g.player.aimAngle = p.aimAngle;

    // firing
    let firing = false;
    if (g.inputMode === 'touch') {
      firing = Boolean(autoTarget) && !p.moveEngaged;
    } else {
      firing = pointerState.mouseDown;
    }
    if (firing && p.reloadTimer <= 0 && p.ammo > 0 && p.fireTimer <= 0) shoot();
    if (p.ammo <= 0 && p.reloadTimer <= 0) startReload();

    // 补给充能条充满提示（正式弹出补给卡在 checkChargeFull 中统一处理）
    const need = p.chargeNeed || chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
    if (p.charge >= need && !p.chargeReadyPlayed) {
      p.chargeReadyPlayed = true;
      audio.sfx('charge_ready', { throttle: 200 });
    }
    p.charge = clamp(p.charge, 0, Math.max(need, p.charge));
  }

  /* ---------------------------- Update: enemies -------------------------- */

  function moveEnemy(e, vx, vy, dt) {
    e.x += vx * dt;
    e.y += vy * dt;
    resolveObstacleCollision(e, e.radius, g.arena.obstacles, activeBounds);
  }

  function steerToward(e, tx, ty, speed, dt) {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const d = Math.hypot(dx, dy) || 1;
    moveEnemy(e, (dx / d) * speed, (dy / d) * speed, dt);
  }

  function enemyCollisionWithPlayer(e) {
    const p = g.player;
    if (e.dead) return;
    if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius - 1.2) {
      const dmg = Math.max(1, (ENEMY_TYPES[e.type].contactDamage || 5) * e.damageMult);
      if (p.invuln <= 0 && p.hp > 0) {
        hurtPlayer(dmg, { sourceX: e.x, sourceY: e.y });
        if (e.type === 'duck' && e.state === 'charge') {
          e.state = 'stun';
          e.timer = ENEMY_TYPES.duck.stunTime;
          e.vx = 0; e.vy = 0;
          audio.sfx('duck_stun', { throttle: 100 });
        }
      }
    }
  }

  function updateSpring(e, dt) {
    const def = ENEMY_TYPES.spring;
    e.timer -= dt;
    if (e.state === 'idle') {
      steerToward(e, g.player.x, g.player.y, 22 * e.speedMult, dt);
      if (e.timer <= 0) {
        e.state = 'crouch';
        e.timer = def.crouchTime;
        e.angle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
      }
    } else if (e.state === 'crouch') {
      if (e.timer <= 0) {
        e.state = 'leap';
        e.timer = def.leapTime;
        e.angle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
        e.vx = Math.cos(e.angle) * def.leapSpeed * e.speedMult;
        e.vy = Math.sin(e.angle) * def.leapSpeed * e.speedMult;
        audio.sfx('spring_jump', { throttle: 80, pitch: 0.95 + e.seed * 0.1 });
      }
    } else if (e.state === 'leap') {
      moveEnemy(e, e.vx, e.vy, dt);
      if (e.timer <= 0) {
        e.state = 'land';
        e.timer = def.landTime;
        audio.sfx('spring_land', { throttle: 80 });
        addRing(e.x, e.y + 4, 8, 'a', 0.2);
      }
    } else if (e.state === 'land') {
      if (e.timer <= 0) {
        e.state = 'idle';
        e.timer = 0.35 + g.rng() * 0.3;
      }
    }
  }

  function updateBalloon(e, dt) {
    const def = ENEMY_TYPES.balloon;
    const p = g.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.state === 'inflate') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'shoot';
        e.timer = 0.15;
        const eb = alloc(g.enemyBullets);
        if (eb) {
          const ang = Math.atan2(dy, dx);
          eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(ang) * def.shotSpeed; eb.vy = Math.sin(ang) * def.shotSpeed;
          eb.radius = 3; eb.life = def.shotLife; eb.damage = def.shotDamage * e.damageMult; eb.kind = 'drop';
        }
        audio.sfx('balloon_shoot', { throttle: 70 });
      }
      return;
    }
    if (e.state === 'shoot') {
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'float'; e.attackTimer = def.attackInterval; }
      return;
    }
    // float
    e.state = 'float';
    let vx = 0;
    let vy = 0;
    const ux = dx / dist;
    const uy = dy / dist;
    if (dist < def.minRange) { vx = -ux; vy = -uy; }
    else if (dist > def.maxRange) { vx = ux; vy = uy; }
    else { vx = -uy * e.dir; vy = ux * e.dir; }
    moveEnemy(e, vx * def.driftSpeed * e.speedMult, vy * def.driftSpeed * e.speedMult, dt);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.state = 'inflate';
      e.timer = def.inflateTime;
      audio.sfx('balloon_inflate', { throttle: 120, pitch: 0.95 + e.seed * 0.15 });
    }
  }

  function updateSlime(e, dt) {
    const def = ENEMY_TYPES[e.type];
    if (e.hopLeft > 0) {
      e.hopLeft -= dt;
      e.state = 'idle';
      moveEnemy(e, e.vx, e.vy, dt);
      if (e.hopLeft <= 0) { e.state = 'squash'; e.timer = 0.12; }
      return;
    }
    if (e.state === 'squash') {
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'idle'; e.timer = 0.1 + g.rng() * 0.2; }
      return;
    }
    e.state = 'idle';
    e.timer -= dt;
    if (e.timer <= 0) {
      const ang = Math.atan2(g.player.y - e.y, g.player.x - e.x);
      e.vx = Math.cos(ang) * def.hopSpeed * e.speedMult;
      e.vy = Math.sin(ang) * def.hopSpeed * e.speedMult;
      e.hopLeft = def.hopTime * 0.72;
      e.timer = def.hopTime;
      audio.sfx('slime_hop', { throttle: 100, pitch: 0.9 + e.seed * 0.2 });
    }
  }

  function updateDuck(e, dt) {
    const def = ENEMY_TYPES.duck;
    if (e.state === 'wind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'charge';
        e.timer = def.chargeTime;
        e.angle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
        e.vx = Math.cos(e.angle) * def.chargeSpeed * e.speedMult;
        e.vy = Math.sin(e.angle) * def.chargeSpeed * e.speedMult;
        audio.sfx('duck_charge', { throttle: 100 });
      }
      return;
    }
    if (e.state === 'charge') {
      e.timer -= dt;
      const nx = e.x + e.vx * dt;
      const ny = e.y + e.vy * dt;
      const hitObstacle = Boolean(queryObstacleHit(nx, ny, e.radius, g.arena.obstacles));
      const hitWall = nx <= activeBounds.left + e.radius || nx >= activeBounds.right - e.radius || ny <= activeBounds.top + e.radius || ny >= activeBounds.bottom - e.radius;
      if (hitObstacle || hitWall) {
        e.state = 'stun';
        e.timer = def.stunTime;
        e.vx = 0; e.vy = 0;
        audio.sfx('duck_stun', { throttle: 80 });
        addRawParticles(e.x, e.y, 6, ['y', 'w']);
        damageEnemy(e, 10, { x: e.x, y: e.y, weak: false, source: 'duck-wall' });
      } else {
        e.x = nx; e.y = ny;
        if (e.timer <= 0) { e.state = 'stun'; e.timer = def.stunTime; }
      }
      return;
    }
    if (e.state === 'stun') {
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'idle'; e.timer = 0.8 + g.rng() * 0.6; }
      return;
    }
    // idle
    e.timer -= dt;
    steerToward(e, g.player.x, g.player.y, 28 * e.speedMult, dt);
    if (e.timer <= 0) {
      e.state = 'wind';
      e.timer = def.windTime;
      e.angle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
      audio.sfx('duck_charge', { throttle: 100, pitch: 0.8 });
    }
  }

  function addRawParticles(x, y, count, colors) {
    spawnParticles(x, y, count, colors, 55);
  }

  function updateBlock(e, dt) {
    const def = ENEMY_TYPES.block;
    if (e.state === 'wind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'throw';
        e.timer = 0.2;
        const ang = Math.atan2(g.player.y - e.y, g.player.x - e.x);
        const eb = alloc(g.enemyBullets);
        if (eb) {
          eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(ang) * def.throwSpeed; eb.vy = Math.sin(ang) * def.throwSpeed;
          eb.radius = 4; eb.life = def.throwLife; eb.damage = def.throwDamage * e.damageMult; eb.kind = 'block';
        }
        audio.sfx('block_throw', { throttle: 80 });
        e.throwTimer = def.throwInterval;
      }
      return;
    }
    if (e.state === 'throw') {
      e.timer -= dt;
      if (e.timer <= 0) e.state = 'idle';
      return;
    }
    e.state = 'idle';
    const dist = Math.hypot(g.player.x - e.x, g.player.y - e.y);
    if (dist > def.keepRange) steerToward(e, g.player.x, g.player.y, def.moveSpeed * e.speedMult, dt);
    e.throwTimer -= dt;
    if (e.throwTimer <= 0 && dist < 135) {
      e.state = 'wind';
      e.timer = def.windTime;
      audio.sfx('block_throw', { throttle: 100, pitch: 0.8 });
    }
  }

  function updateMouseEnemy(e, dt) {
    const def = ENEMY_TYPES.mouse;
    const p = g.player;
    const distNow = Math.hypot(p.x - e.x, p.y - e.y);
    if (e.state === 'fuse') {
      e.timer -= dt;
      e.fuseTick -= dt;
      if (e.fuseTick <= 0) {
        e.fuseTick = 0.16;
        audio.sfx('mouse_fuse', { throttle: 100 });
      }
      if (e.timer <= 0) {
        // 引信结束：主角已跑远就取消爆炸，回到追击，不会原地空炸
        if (distNow > def.explodeRadius + (def.giveUpRange || 34)) {
          e.state = 'run';
          e.timer = (def.chaseTime || 2.8);
          e.fuseTick = 0;
          return;
        }
        const r = def.explodeRadius;
        addRing(e.x, e.y, r, 'x', 0.3);
        spawnParticles(e.x, e.y, 18, ['x', 'y', 'o', 'w'], 110);
        addShake(3.5);
        audio.sfx('mouse_boom', { throttle: 80 });
        if (distNow <= r + p.radius) {
          hurtPlayer(def.explodeDamage * e.damageMult, { sourceX: e.x, sourceY: e.y });
        }
        e.dead = true;
      }
      return;
    }
    e.state = 'run';
    e.timer -= dt;
    const ang = Math.atan2(p.y - e.y, p.x - e.x);
    const wobble = Math.sin(g.time * 12 + e.seed * 9) * 0.9;
    const dir = ang + wobble;
    moveEnemy(e, Math.cos(dir) * def.runSpeed * e.speedMult, Math.sin(dir) * def.runSpeed * e.speedMult, dt);
    const dist = Math.hypot(p.x - e.x, p.y - e.y);
    if (dist <= (def.fuseTriggerRange || 18)) {
      // 只有贴近主角才点燃引信
      e.state = 'fuse';
      e.timer = def.fuseTime;
      e.fuseTick = 0;
      audio.sfx('mouse_fuse', { throttle: 60 });
    } else if (e.timer <= 0) {
      // 追击超时但离得远：不爆炸，给自己续一段追击时间
      e.timer = 1.2;
    }
  }

  function updateCannon(e, dt) {
    const def = ENEMY_TYPES.cannon;
    // 固定炮台：不移动，只按节拍蓄力后抛射一枚越障糖弹
    if (e.state === 'wind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'idle';
        e.timer = def.throwInterval * (0.9 + g.rng() * 0.2);
        const ang = Math.atan2(g.player.y - e.y, g.player.x - e.x);
        const eb = alloc(g.enemyBullets);
        if (eb) {
          eb.x = e.x; eb.y = e.y;
          eb.vx = Math.cos(ang) * def.lobSpeed; eb.vy = Math.sin(ang) * def.lobSpeed;
          eb.radius = 3.5; eb.life = def.lobLife; eb.damage = def.lobDamage * e.damageMult;
          eb.kind = 'lob'; eb.overObstacle = true;
        }
        audio.sfx('cannon_fire', { throttle: 100 });
        addRing(e.x, e.y, 9, 'p', 0.2);
      }
      return;
    }
    e.state = 'idle';
    e.timer -= dt;
    if (e.timer <= 0) {
      e.state = 'wind';
      e.timer = def.windTime;
      e.angle = Math.atan2(g.player.y - e.y, g.player.x - e.x);
      audio.sfx('cannon_wind', { throttle: 140 });
    }
  }

  function updateBouncer(e, dt) {
    const def = ENEMY_TYPES.bouncer;
    const p = g.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.state === 'wind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'idle';
        e.attackTimer = def.fireInterval;
        const ang = Math.atan2(dy, dx);
        const eb = alloc(g.enemyBullets);
        if (eb) {
          eb.x = e.x; eb.y = e.y;
          eb.vx = Math.cos(ang) * def.shotSpeed; eb.vy = Math.sin(ang) * def.shotSpeed;
          eb.radius = 3; eb.life = def.shotLife; eb.damage = def.shotDamage * e.damageMult;
          eb.kind = 'bounce'; eb.bounces = def.bounces;
        }
        audio.sfx('bouncer_shoot', { throttle: 90 });
      }
      return;
    }
    e.state = 'idle';
    const ux = dx / dist;
    const uy = dy / dist;
    if (dist < def.minRange) moveEnemy(e, -ux * def.driftSpeed * e.speedMult, -uy * def.driftSpeed * e.speedMult, dt);
    else if (dist > def.maxRange) moveEnemy(e, ux * def.driftSpeed * e.speedMult, uy * def.driftSpeed * e.speedMult, dt);
    else moveEnemy(e, -uy * e.dir * def.driftSpeed * e.speedMult, ux * e.dir * def.driftSpeed * e.speedMult, dt);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.state = 'wind';
      e.timer = def.windTime;
      audio.sfx('bouncer_wind', { throttle: 120 });
    }
  }

  function updateLaser(e, dt) {
    const def = ENEMY_TYPES.laser;
    const p = g.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.state === 'wind') {
      e.timer -= dt;
      // 蓄力前半段锁定方向，最后 0.22 秒仍有轻微修正，给玩家侧移空间
      if (e.timer > 0.18) e.beamAngle = Math.atan2(dy, dx);
      if (e.timer <= 0) {
        e.state = 'fire';
        e.timer = def.beamLife;
        audio.sfx('laser_fire', { throttle: 120 });
        const x2 = e.x + Math.cos(e.beamAngle) * def.beamLength;
        const y2 = e.y + Math.sin(e.beamAngle) * def.beamLength;
        if (p.invuln <= 0 && pointSegmentDistance(p.x, p.y, e.x, e.y, x2, y2) <= 4.2 + p.radius) {
          hurtPlayer(def.beamDamage * e.damageMult, { sourceX: e.x, sourceY: e.y });
        }
        spawnParticles(e.x + Math.cos(e.beamAngle) * 10, e.y + Math.sin(e.beamAngle) * 10, 6, ['s', 'b', 'w'], 60);
      }
      return;
    }
    if (e.state === 'fire') {
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'idle'; e.timer = def.laserInterval; }
      return;
    }
    e.state = 'idle';
    if (dist > def.keepRange) moveEnemy(e, (dx / dist) * def.moveSpeed * e.speedMult, (dy / dist) * def.moveSpeed * e.speedMult, dt);
    else if (dist < def.keepRange - 34) moveEnemy(e, -(dx / dist) * def.moveSpeed * e.speedMult, -(dy / dist) * def.moveSpeed * e.speedMult, dt);
    else moveEnemy(e, -(dy / dist) * e.dir * def.moveSpeed * 0.6, (dx / dist) * e.dir * def.moveSpeed * 0.6, dt);
    e.timer -= dt;
    if (e.timer <= 0) {
      e.state = 'wind';
      e.timer = def.windTime;
      e.beamAngle = Math.atan2(dy, dx);
      audio.sfx('laser_charge', { throttle: 140 });
    }
  }

  function updateMummy(e, dt) {
    const def = ENEMY_TYPES.mummy;
    if (e.state === 'reviving') {
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'chase'; e.invuln = 0; e.shieldTimer = 0.8; }
      return;
    }
    e.state = 'chase';
    steerToward(e, g.player.x, g.player.y, def.moveSpeed * e.speedMult, dt);
  }

  function updateShielder(e, dt) {
    const def = ENEMY_TYPES.shielder;
    const p = g.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.state = 'idle';
    if (dist > def.keepRange) moveEnemy(e, (dx / dist) * def.moveSpeed * e.speedMult, (dy / dist) * def.moveSpeed * e.speedMult, dt);
    else if (dist < def.keepRange - 38) moveEnemy(e, -(dx / dist) * def.moveSpeed * e.speedMult, -(dy / dist) * def.moveSpeed * e.speedMult, dt);
    else moveEnemy(e, -(dy / dist) * e.dir * def.moveSpeed, (dx / dist) * e.dir * def.moveSpeed, dt);
    e.timer -= dt;
    if (e.timer <= 0) {
      e.timer = def.shieldInterval;
      e.state = 'cast';
      e.attackTimer = 0.35;
      let count = 0;
      for (const other of g.enemies) {
        if (other.dead || other === e || other.type === 'boss') continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= def.shieldRange) {
          other.shieldTimer = Math.max(other.shieldTimer || 0, def.shieldDuration);
          count += 1;
        }
      }
      addRing(e.x, e.y, def.shieldRange * 0.6, 's', 0.3);
      if (count > 0) addFloat(e.x, e.y - e.radius - 6, 'SHIELD!', '#C8F0FF', 1, 0.75);
      audio.sfx('shielder_cast', { throttle: 140 });
    }
  }

  function updateBlinker(e, dt) {
    const def = ENEMY_TYPES.blinker;
    const p = g.player;
    if (e.state === 'blinkWind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        // 瞬移到主角周围一圈，并避开障碍物
        const ang = g.rng() * Math.PI * 2;
        const rad = def.blinkRangeMin + g.rng() * (def.blinkRangeMax - def.blinkRangeMin);
        const pt = { x: p.x + Math.cos(ang) * rad, y: p.y + Math.sin(ang) * rad };
        resolveObstacleCollision(pt, e.radius + 1, g.arena.obstacles, activeBounds);
        e.x = pt.x; e.y = pt.y;
        e.invuln = 0.12;
        e.blinkAngle = Math.atan2(p.y - e.y, p.x - e.x);
        e.angle = e.blinkAngle;
        e.state = 'strikeWind';
        e.timer = def.strikeWind;
        addRing(e.x, e.y, 14, 'u', 0.25);
        spawnParticles(e.x, e.y, 10, ['u', 'v', 'w'], 70);
        audio.sfx('blinker_teleport', { throttle: 100 });
      }
      return;
    }
    if (e.state === 'strikeWind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'strike';
        e.timer = def.strikeTime;
        e.vx = Math.cos(e.blinkAngle) * def.strikeSpeed * e.speedMult;
        e.vy = Math.sin(e.blinkAngle) * def.strikeSpeed * e.speedMult;
      }
      return;
    }
    if (e.state === 'strike') {
      e.timer -= dt;
      moveEnemy(e, e.vx, e.vy, dt);
      if (e.timer <= 0) { e.state = 'recover'; e.timer = def.recoverTime; }
      return;
    }
    if (e.state === 'recover') {
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'idle'; e.timer = def.teleportInterval; }
      return;
    }
    e.state = 'idle';
    e.timer -= dt;
    if (e.timer <= 0) {
      // 瞬移到主角周围，选择不与障碍物重叠的落点
      const ang = g.rng() * Math.PI * 2;
      const rad = def.blinkRangeMin + g.rng() * (def.blinkRangeMax - def.blinkRangeMin);
      const pt = { x: p.x + Math.cos(ang) * rad, y: p.y + Math.sin(ang) * rad };
      resolveObstacleCollision(pt, e.radius + 1, g.arena.obstacles, activeBounds);
      e.x = pt.x; e.y = pt.y;
      e.invuln = 0.12;
      e.blinkAngle = Math.atan2(p.y - e.y, p.x - e.x);
      e.angle = e.blinkAngle;
      e.state = 'strikeWind';
      e.timer = def.strikeWind;
      addRing(e.x, e.y, 14, 'u', 0.25);
      spawnParticles(e.x, e.y, 10, ['u', 'v', 'w'], 70);
      audio.sfx('blinker_teleport', { throttle: 100 });
    }
  }

  function updateBoss(e, dt) {
    const def = ENEMY_TYPES.boss;
    const p = g.player;
    const variant = BOSS_VARIANTS.find((v) => v.id === e.bossVariant) || BOSS_VARIANTS[0];
    const base = variant.base;
    const ratio = e.hp / e.maxHp;
    const desired = ratio > 0.68 ? 1 : (ratio > 0.35 ? 2 : 3);
    if (desired > e.bossPhase) {
      e.bossPhase = desired;
      audio.sfx('boss_phase');
      addShake(5);
      addRing(e.x, e.y, 46, 'y', 0.4);
      spawnParticles(e.x, e.y, 20, ['y', 'q', 'w'], 110);
      if (base === 'slime') {
        // 史莱姆王：换阶段分裂小布丁
        const n = desired === 2 ? 2 : 3;
        for (let i = 0; i < n; i += 1) {
          const ang = (i / n) * Math.PI * 2 + g.rng();
          const mini = spawnEnemy('slimelet', e.x + Math.cos(ang) * 22, e.y + Math.sin(ang) * 22, { scale: g.wavePlan.scale, hpMult: 1.2 });
          if (mini) mini.invuln = 0.2;
        }
      } else if (base === 'mouse') {
        for (let i = 0; i < 2; i += 1) {
          const pt = spawnPointFor(6);
          spawnEnemy('mouse', pt.x, pt.y, { scale: g.wavePlan.scale });
        }
      }
      if (base === 'spring') {
        // 弹簧王：阶段切换震地糖浪
        const count = 8;
        for (let i = 0; i < count; i += 1) {
          const eb = alloc(g.enemyBullets);
          if (!eb) break;
          const a = (i / count) * Math.PI * 2;
          eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(a) * 52; eb.vy = Math.sin(a) * 52;
          eb.radius = 3; eb.life = 3.6; eb.damage = def.bulletDamage * 0.7 * e.damageMult; eb.kind = 'ring';
        }
        addShake(4);
      }
      g.banner = { text: `PHASE ${desired}`, sub: desired === 3 ? `${variant.trait}! CORE EXPOSED` : `${variant.trait}!`, life: 1.4, maxLife: 1.4, color: PALETTE.x };
      e.throwTimer = Math.min(e.throwTimer, 0.7);
      e.ringTimer = Math.min(e.ringTimer, 1.2);
    }
    if (e.bossState === 'wind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.bossState = 'charge';
        e.timer = def.chargeTime;
        e.angle = Math.atan2(p.y - e.y, p.x - e.x);
        const cs = def.chargeSpeed * (base === 'duck' ? 1.15 : 1) * e.speedMult;
        e.vx = Math.cos(e.angle) * cs;
        e.vy = Math.sin(e.angle) * cs;
        audio.sfx('boss_roar', { throttle: 150 });
      }
      return;
    }
    if (e.bossState === 'charge') {
      e.timer -= dt;
      const nx = e.x + e.vx * dt;
      const ny = e.y + e.vy * dt;
      const hitWall = nx <= activeBounds.left + e.radius || nx >= activeBounds.right - e.radius || ny <= activeBounds.top + e.radius || ny >= activeBounds.bottom - e.radius;
      if (hitWall || queryObstacleHit(nx, ny, e.radius, g.arena.obstacles)) {
        e.bossState = 'idle';
        e.chargeCooldown = base === 'duck' && e.bossPhase >= 2 ? 1.5 : 2.8;
        addShake(4);
        audio.sfx('boss_slam', { throttle: 120 });
        // 通用 Boss 技能：撞击时放出震地糖浪
        if (e.bossPhase >= 2 || base === 'spring') {
          const count = 6;
          for (let i = 0; i < count; i += 1) {
            const eb = alloc(g.enemyBullets);
            if (!eb) break;
            const a = (i / count) * Math.PI * 2 + g.time;
            eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(a) * 44; eb.vy = Math.sin(a) * 44;
            eb.radius = 3; eb.life = 3.4; eb.damage = def.bulletDamage * 0.65 * e.damageMult; eb.kind = 'ring';
          }
          addRing(e.x, e.y, 42, 'y', 0.3);
        }
      } else {
        e.x = nx; e.y = ny;
        if (e.timer <= 0) { e.bossState = 'idle'; e.chargeCooldown = base === 'duck' && e.bossPhase >= 2 ? 1.6 : 2.8; }
      }
      return;
    }
    // idle movement: slow drift toward player, keep some distance
    e.bossState = e.bossThrowAnim > 0 ? 'throw' : 'idle';
    if (e.bossThrowAnim > 0) e.bossThrowAnim -= dt;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const drift = e.bossPhase === 3 ? 34 : 23;
    if (dist > 90) moveEnemy(e, (dx / dist) * drift * e.speedMult, (dy / dist) * drift * e.speedMult, dt);
    else if (dist < 62) moveEnemy(e, -(dx / dist) * drift * 0.6, -(dy / dist) * drift * 0.6, dt);

    // 通用技能 1：糖弹扇面（气球王会额外多射两发）
    e.throwTimer -= dt;
    if (e.throwTimer <= 0) {
      e.throwTimer = e.bossPhase === 3 ? 0.95 : (e.bossPhase === 2 ? 1.2 : 1.45);
      e.bossThrowAnim = 0.25;
      const ang = Math.atan2(dy, dx);
      let count = e.bossPhase === 3 ? 5 : (e.bossPhase === 2 ? 3 : 2);
      if (base === 'balloon') count += 2;
      const spreadTotal = base === 'balloon' ? 0.85 : 0.6;
      for (let i = 0; i < count; i += 1) {
        const eb = alloc(g.enemyBullets);
        if (!eb) continue;
        const off = count > 1 ? ((i / (count - 1)) - 0.5) * spreadTotal : 0;
        const a = ang + off;
        const sp = base === 'balloon' ? 86 : 78;
        eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(a) * sp; eb.vy = Math.sin(a) * sp;
        eb.radius = 3.2; eb.life = 4.2; eb.damage = def.bulletDamage * e.damageMult; eb.kind = base === 'balloon' ? 'drop' : 'ring';
      }
      audio.sfx('balloon_shoot', { throttle: 100, pitch: 0.55 });
    }
    // 通用技能 2：环形弹幕（阶段 2 起）
    if (e.bossPhase >= 2) {
      e.ringTimer -= dt;
      if (e.ringTimer <= 0) {
        e.ringTimer = e.bossPhase === 3 ? 2.0 : 2.6;
        const count = e.bossPhase === 3 ? 14 : 10;
        const baseAng = g.time * 0.7;
        for (let i = 0; i < count; i += 1) {
          const eb = alloc(g.enemyBullets);
          if (!eb) break;
          const a = baseAng + (i / count) * Math.PI * 2;
          eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(a) * 50; eb.vy = Math.sin(a) * 50;
          eb.radius = 3; eb.life = 4.2; eb.damage = def.bulletDamage * 0.75 * e.damageMult; eb.kind = 'ring';
        }
        audio.sfx('balloon_shoot', { throttle: 100, pitch: 0.7 });
      }
    }
    // 通用技能 3：召唤小怪（Boss 本体特性会影响召唤物）
    e.summonTimer -= dt;
    if (e.summonTimer <= 0) {
      e.summonTimer = e.bossPhase === 3 ? 6 : 5.2;
      const alive = g.enemies.filter((x) => !x.dead).length;
      if (alive < 10) {
        const pool = base === 'mouse' ? ['mouse', 'spring'] : (base === 'slime' ? ['slime', 'slimelet'] : ['spring', 'balloon', 'slime']);
        for (let i = 0; i < 2; i += 1) {
          const pt = spawnPointFor(7);
          spawnEnemy(pool[(i + Math.floor(g.rng() * pool.length)) % pool.length], pt.x, pt.y, { scale: g.wavePlan.scale, elite: false });
        }
        audio.sfx('spring_jump', { throttle: 120, pitch: 0.7 });
      }
    }
    // 通用技能 4：蓄力冲锋（阶段 3 所有 Boss；橡皮鸭王阶段 2 起就会连续冲锋）
    const canCharge = e.bossPhase === 3 || (base === 'duck' && e.bossPhase >= 2);
    if (canCharge) {
      e.chargeCooldown -= dt;
      if (e.chargeCooldown <= 0) {
        e.bossState = 'wind';
        e.timer = def.chargeWind * (base === 'duck' ? 0.85 : 1);
        e.angle = Math.atan2(dy, dx);
        audio.sfx('boss_slam', { throttle: 120, pitch: 0.8 });
      }
    }
  }

function updateSlingshot(e, dt) {
    const def = ENEMY_TYPES.slingshot;
    const p = g.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.state === 'wind') {
      e.timer -= dt;
      // 最后 0.2 秒才锁定，给玩家躲到障碍后面的窗口
      if (e.timer > 0.2) e.angle = Math.atan2(dy, dx);
      if (e.timer <= 0) {
        const eb = alloc(g.enemyBullets);
        if (eb) {
          eb.x = e.x; eb.y = e.y;
          eb.vx = Math.cos(e.angle) * def.shotSpeed; eb.vy = Math.sin(e.angle) * def.shotSpeed;
          eb.radius = 3; eb.life = def.shotLife; eb.damage = def.shotDamage * e.damageMult;
          eb.kind = 'drop'; eb.overObstacle = false;
        }
        e.state = 'idle';
        e.attackTimer = def.fireInterval;
        audio.sfx('cannon_fire', { throttle: 110, pitch: 1.25 });
      }
      return;
    }
    e.state = 'idle';
    if (dist > def.keepRange) moveEnemy(e, (dx / dist) * def.moveSpeed * e.speedMult, (dy / dist) * def.moveSpeed * e.speedMult, dt);
    e.attackTimer = (e.attackTimer || def.fireInterval) - dt;
    if (e.attackTimer <= 0) {
      e.state = 'wind';
      e.timer = def.windTime;
      e.angle = Math.atan2(dy, dx);
      audio.sfx('laser_charge', { throttle: 140, pitch: 0.85 });
    }
  }

  function updateBattery(e, dt) {
    const def = ENEMY_TYPES.battery;
    const p = g.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.state === 'pulse') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'idle';
        e.attackTimer = def.pulseInterval;
        addRing(e.x, e.y, def.pulseRange, 'y', 0.35);
        spawnParticles(e.x, e.y, 10, ['y', 'w', 'i'], 65);
        audio.sfx('shielder_cast', { throttle: 120, pitch: 1.2 });
        let buffed = 0;
        for (const other of g.enemies) {
          if (other.dead || other === e) continue;
          if (Math.hypot(other.x - e.x, other.y - e.y) <= def.pulseRange) {
            other.hasteTimer = Math.max(other.hasteTimer || 0, def.hasteTime);
            buffed += 1;
          }
        }
        if (buffed > 0) addFloat(e.x, e.y - e.radius - 6, 'HASTE!', '#FFD15C', 1, 0.7);
        if (dist <= def.pulseRange * 0.62) {
          hurtPlayer(def.shockDamage * e.damageMult, { sourceX: e.x, sourceY: e.y });
        }
      }
      return;
    }
    e.state = 'idle';
    if (dist > 78) moveEnemy(e, (dx / dist) * def.moveSpeed * e.speedMult, (dy / dist) * def.moveSpeed * e.speedMult, dt);
    else if (dist < 44) moveEnemy(e, -(dx / dist) * def.moveSpeed, -(dy / dist) * def.moveSpeed, dt);
    e.attackTimer = (e.attackTimer || def.pulseInterval) - dt;
    if (e.attackTimer <= 0) {
      e.state = 'pulse';
      e.timer = 0.55;
      audio.sfx('blinker_charge', { throttle: 130, pitch: 0.7 });
      addFloat(e.x, e.y - e.radius - 6, 'LEAK!', '#FFD15C', 1, 0.55);
    }
  }

  function updateBubbleCrab(e, dt) {
    const def = ENEMY_TYPES.bubblecrab;
    const p = g.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.state === 'wind') {
      e.timer -= dt;
      if (e.timer <= 0) {
        const eb = alloc(g.enemyBullets);
        if (eb) {
          const ang = Math.atan2(dy, dx);
          eb.x = e.x + Math.cos(ang) * 8; eb.y = e.y + Math.sin(ang) * 8;
          eb.vx = Math.cos(ang) * def.bubbleSpeed; eb.vy = Math.sin(ang) * def.bubbleSpeed;
          eb.radius = def.bubbleRadius; eb.life = def.bubbleLife; eb.damage = 7 * e.damageMult;
          eb.kind = 'bubble'; eb.hp = def.bubbleHp; eb.overObstacle = false;
        }
        e.state = 'idle';
        e.attackTimer = def.bubbleInterval;
        audio.sfx('balloon_shoot', { throttle: 80, pitch: 1.25 });
      }
      return;
    }
    e.state = 'idle';
    if (dist > def.keepRange) moveEnemy(e, (dx / dist) * def.moveSpeed * e.speedMult, (dy / dist) * def.moveSpeed * e.speedMult, dt);
    else if (dist < def.keepRange - 36) moveEnemy(e, -(dx / dist) * def.moveSpeed, -(dy / dist) * def.moveSpeed, dt);
    e.attackTimer = (e.attackTimer || def.bubbleInterval) - dt;
    if (e.attackTimer <= 0) {
      e.state = 'wind';
      e.timer = def.windTime;
      audio.sfx('balloon_inflate', { throttle: 100, pitch: 1.2 });
    }
  }

  function updateSpiky(e, dt) {
    const def = ENEMY_TYPES.spiky;
    const dx = g.player.x - e.x;
    const dy = g.player.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (e.state === 'curl') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.state = 'idle';
        e.timer = def.openTime;
        addFloat(e.x, e.y - e.radius - 6, 'OPEN!', '#FFE066', 1, 0.55);
      }
      return;
    }
    e.state = 'idle';
    steerToward(e, g.player.x, g.player.y, def.moveSpeed * e.speedMult, dt);
    e.timer -= dt;
    if (e.timer <= 0) {
      e.state = 'curl';
      e.timer = def.curlTime;
      audio.sfx('spring_land', { throttle: 90, pitch: 0.75 });
    }
  }

  function updateGacha(e, dt) {
    const def = ENEMY_TYPES.gacha;
    if (e.state === 'summon') {
      e.timer -= dt;
      if (e.timer <= 0) {
        const aliveMinions = g.enemies.filter((x) => !x.dead && x.summonedBy === e.id).length;
        const room = def.maxMinions - aliveMinions;
        const count = Math.min(room, 2);
        for (let i = 0; i < count; i += 1) {
          const type = g.rng() < 0.55 ? 'slimelet' : 'spring';
          const ang = g.rng() * Math.PI * 2;
          const mini = spawnEnemy(type, e.x + Math.cos(ang) * 12, e.y + Math.sin(ang) * 12 + 4, {
            scale: g.wavePlan ? g.wavePlan.scale : waveScale(1), elite: false, hpMult: type === 'spring' ? 0.5 : 0.9, damageMult: 0.7
          });
          if (mini) {
            mini.summonedBy = e.id;
            mini.invuln = 0.15;
            addRing(mini.x, mini.y, 10, 'p', 0.2);
          }
        }
        if (count > 0) {
          addFloat(e.x, e.y - e.radius - 6, 'CAPSULE!', '#FF8FA8', 1, 0.75);
          audio.sfx('card_pick', { throttle: 100, pitch: 1.2 });
        }
        e.state = 'idle';
        e.summonTimer = def.summonInterval;
      }
      return;
    }
    e.state = 'idle';
    steerToward(e, g.player.x, g.player.y, def.moveSpeed * e.speedMult, dt);
    e.summonTimer = (e.summonTimer || def.summonInterval) - dt;
    if (e.summonTimer <= 0) {
      e.state = 'summon';
      e.timer = def.summonWind;
      audio.sfx('cannon_wind', { throttle: 110, pitch: 1.2 });
    }
  }

  function updateClown(e, dt) {
    const def = ENEMY_TYPES.clown;
    if (e.state === 'phase') {
      e.timer -= dt;
      const dx = g.player.x - e.x;
      const dy = g.player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      moveEnemy(e, (dx / d) * 18, (dy / d) * 18, dt);
      if (e.timer <= 0) {
        e.state = 'idle';
        e.phaseTimer = def.phaseInterval;
        addFloat(e.x, e.y - e.radius - 6, 'HERE!', '#FF8FA8', 1, 0.55);
      }
      return;
    }
    e.state = 'idle';
    steerToward(e, g.player.x, g.player.y, def.moveSpeed * e.speedMult, dt);
    e.phaseTimer = (e.phaseTimer || def.phaseInterval) - dt;
    if (e.phaseTimer <= 0) {
      e.state = 'phase';
      e.timer = def.phaseTime;
      audio.sfx('blinker_teleport', { throttle: 100, pitch: 1.3 });
      addRing(e.x, e.y, 14, 's', 0.25);
    }
  }

  function updateBlasts(dt) {
    if (!g || !g.blasts || !g.blasts.length) return;
    for (let i = g.blasts.length - 1; i >= 0; i -= 1) {
      const b = g.blasts[i];
      b.timer -= dt;
      if (b.timer <= 0) {
        g.blasts.splice(i, 1);
        addRing(b.x, b.y, b.radius, 'x', 0.3);
        spawnParticles(b.x, b.y, 16, ['x', 'y', 'p', 'w'], 95);
        audio.sfx('mouse_boom', { throttle: 80 });
        const p = g.player;
        if (p.invuln <= 0 && Math.hypot(p.x - b.x, p.y - b.y) <= b.radius + p.radius * 0.5) {
          hurtPlayer(b.damage, { sourceX: b.x, sourceY: b.y });
        }
      }
    }
  }

  function currentUlt() {
    return ULTS[g && g.ultId] || ULTS[selectedUltId] || ULTS['sugar-overload'];
  }

  function castUlt() {
    if (!g || (g.phase !== 'playing' && g.phase !== 'portal')) return false;
    const ult = currentUlt();
    if (g.ultCooldown > 0) {
      audio.sfx('deny', { throttle: 160 });
      addFloat(g.player.x, g.player.y - 18, `COOLDOWN ${Math.ceil(g.ultCooldown)}s`, '#C8F0FF', 1, 0.6);
      return false;
    }
    if (g.ultEnergy < ult.energyMax) {
      audio.sfx('deny', { throttle: 160 });
      return false;
    }
    const p = g.player;
    g.ultEnergy = 0;
    g.ultCooldown = ult.cooldown;
    g.ultReadyPlayed = false;
    g.stats.ultsUsed = (g.stats.ultsUsed || 0) + 1;
    recordCodex('ults', ult.id);
    if (ult.id === 'sugar-overload') {
      g.ultBuffTimer = ult.duration;
      g.ultWeakTimer = 0;
      addFloat(p.x, p.y - 20, 'SUGAR OVERLOAD!', '#FFF3B0', 1, 0.9);
      addRing(p.x, p.y, 26, 'y', 0.35);
      audio.sfx('frenzy_start', { throttle: 100 });
    } else if (ult.id === 'time-stop') {
      g.ultFreeze = (g.boss && !g.boss.dead) ? ult.bossDuration : ult.duration;
      addFloat(WORLD_W / 2, 42, 'TIME STOP!', '#6ECBFF', 1, 1.0);
      addRing(p.x, p.y, 40, 's', 0.4);
      audio.sfx('boss_phase', { throttle: 100, pitch: 1.3 });
    } else if (ult.id === 'whale-rush') {
      // P1 大肥鲸全屏效果：从舞台下边界外全宽向上横扫，所有敌人（含固定怪）都被海浪向上击退
      g.ultWhale = {
        active: true, x: WORLD_W / 2, y: activeBounds.bottom + 34, waveY: activeBounds.bottom + 34,
        t: 0, dur: 1.15, hitIds: []
      };
      addShake(6);
      audio.sfx('boss_roar', { throttle: 100, pitch: 1.35 });
      addFloat(WORLD_W / 2, 44, 'WHALE RUSH! 全屏海浪', '#6ECBFF', 1, 1.0);
    } else if (ult.id === 'cream-barrier') {
      p.shieldTimer = Math.max(p.shieldTimer, ult.shield);
      const heal = Math.round(p.maxHp * ult.healPct);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      for (const b of g.enemyBullets) {
        if (b.active && Math.hypot(b.x - p.x, b.y - p.y) <= ult.clearRadius) b.active = false;
      }
      addFloat(p.x, p.y - 20, `+${heal} SHIELD!`, '#C8F0FF', 1, 0.9);
      addRing(p.x, p.y, ult.clearRadius, 's', 0.35);
      audio.sfx('shield_gain', { throttle: 100 });
    }
    addShake(2);
    updateHud();
    return true;
  }

  function updateUlt(dt) {
    if (!g) return;
    if (g.ultCooldown > 0) {
      g.ultCooldown = Math.max(0, g.ultCooldown - dt);
      if (g.ultCooldown === 0) {
        addFloat(g.player.x, g.player.y - 18, 'ULT READY!', '#C8F0FF', 1, 0.65);
        audio.sfx('charge_ready', { throttle: 200, pitch: 1.15 });
      }
    }
    if (g.ultFreeze > 0) g.ultFreeze = Math.max(0, g.ultFreeze - dt);
    if (g.ultBuffTimer > 0) {
      g.ultBuffTimer = Math.max(0, g.ultBuffTimer - dt);
      if (g.ultBuffTimer === 0) {
        g.ultWeakTimer = (ULTS['sugar-overload'].weakDuration) || 4;
        addFloat(g.player.x, g.player.y - 18, 'SUGAR CRASH!', '#FF8A3D', 1, 0.9);
        audio.sfx('deny', { throttle: 100, pitch: 0.8 });
      }
    }
    if (g.ultWeakTimer > 0) g.ultWeakTimer = Math.max(0, g.ultWeakTimer - dt);
    if (g.ultWhale && g.ultWhale.active) {
      const w = g.ultWhale;
      w.t += dt;
      const startY = activeBounds.bottom + 34;
      const endY = activeBounds.top - 34;
      w.y = startY + (endY - startY) * Math.min(1, w.t / w.dur);
      w.waveY = w.y;
      w.x = WORLD_W / 2;
      // 海浪线扫过之处清除敌弹
      for (const eb of g.enemyBullets) {
        if (eb.active && eb.y >= w.y - 14) eb.active = false;
      }
      for (const e of g.enemies.slice()) {
        if (e.dead || w.hitIds.includes(e.id)) continue;
        if (e.y >= w.y - 14) {
          w.hitIds.push(e.id);
          const def = ENEMY_TYPES[e.type];
          const dmg = def && def.boss ? ULTS['whale-rush'].bossDamage : ULTS['whale-rush'].damage;
          damageEnemy(e, dmg, {
            x: e.x, y: e.y + e.radius, weak: false, source: 'whale',
            knockY: -ULTS['whale-rush'].knockback, knockX: (g.rng() - 0.5) * 6,
            forceKnock: true
          });
          spawnParticles(e.x, e.y, 10, ['s', 'b', 'w'], 95);
        }
      }
      if (w.t >= w.dur) {
        g.ultWhale.active = false;
        g.ultWhale = null;
      }
    }
  }

function updateEnemies(dt) {
    const list = g.enemies.slice();
    for (const e of list) {
      if (e.dead) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      for (const key of ['poisonCd', 'thunderCd', 'iceHitCd', 'fireHitCd', 'fireLock', 'freezeLock', 'reactionCd', 'iceSlowTimer', 'vulnTimer']) {
        if ((e[key] || 0) > 0) e[key] = Math.max(0, e[key] - dt);
      }
      if ((e.vulnTimer || 0) <= 0) e.vulnMult = 1;
      if (e.poisonTime > 0) {
        e.poisonTime = Math.max(0, e.poisonTime - dt);
        e.poisonTick = (e.poisonTick || 0) - dt;
        if (e.poisonTick <= 0) {
          e.poisonTick = 0.5;
          damageEnemy(e, Math.max(1, (e.poisonDps || 0) * 0.5), { x: e.x, y: e.y - 4, weak: false, source: 'poison', noBurst: true });
          spawnParticles(e.x, e.y - 4, 2, ['i', 'h'], 26);
          if (e.dead) continue;
        }
        if (e.poisonTime === 0) { e.poisonDps = 0; e.poisonTick = 0; }
      }
      if (e.shieldTimer > 0) e.shieldTimer = Math.max(0, e.shieldTimer - dt);
      if (e.slowTimer > 0) {
        e.slowTimer = Math.max(0, e.slowTimer - dt);
        if (e.slowTimer === 0) e.slowMult = 1;
      }
      if (e.hasteTimer > 0) e.hasteTimer = Math.max(0, e.hasteTimer - dt);
      const slow = e.slowTimer > 0 ? (e.slowMult || 1) : 1;
      const haste = e.hasteTimer > 0 ? (ENEMY_TYPES.battery.hasteMult || 1.35) : 1;
      let frenzy = 1;
      if (e.type === 'boss' && e.affixes && e.affixes.includes('frenzy') && e.hp < e.maxHp * 0.5) frenzy = 1.25;
      e.speedMult = (e.baseSpeedMult || 1) * slow * haste * frenzy;
      // Boss 词缀：再生、分裂、激光眼
      if (e.type === 'boss' && e.affixes && e.affixes.length) {
        if (e.affixes.includes('regen') && g.time - (e.lastHitTime || -99) > 3 && e.hp > 0 && e.hp < e.maxHp) {
          e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.005 * dt);
        }
        if (e.affixes.includes('split')) {
          const ratio = e.hp / e.maxHp;
          if (ratio <= 0.66 && (e.splitDone || 0) < 1) {
            e.splitDone = 1;
            spawnBossSplit(e);
          } else if (ratio <= 0.33 && (e.splitDone || 0) < 2) {
            e.splitDone = 2;
            spawnBossSplit(e);
          }
        }
        if (e.affixes.includes('laser-eye')) {
          e.affixLaserTimer = (e.affixLaserTimer || 6) - dt;
          if (e.affixLaserTimer <= 0) {
            e.affixLaserTimer = 6.5;
            for (let i = 0; i < 8; i += 1) {
              const eb = alloc(g.enemyBullets);
              if (!eb) break;
              const ang = (i / 8) * Math.PI * 2 + g.time * 0.6;
              eb.x = e.x; eb.y = e.y; eb.vx = Math.cos(ang) * 104; eb.vy = Math.sin(ang) * 104;
              eb.radius = 3; eb.life = 2.2; eb.damage = 9 * e.damageMult; eb.kind = 'drop'; eb.overObstacle = false;
            }
            addRing(e.x, e.y, 18, 'x', 0.25);
            audio.sfx('laser_fire', { throttle: 120, pitch: 0.8 });
          }
        }
      }
      if (e.type === 'mummy' && e.state === 'reviving') {
        e.timer -= dt;
        if (e.invuln > 0) e.invuln = Math.max(0, e.invuln - dt);
        if (e.timer <= 0) { e.state = 'chase'; e.invuln = 0; e.shieldTimer = Math.max(e.shieldTimer, 0.8); }
        continue;
      }
      if (e.invuln > 0) { e.invuln -= dt; continue; }
      if (e.freezeTimer > 0) {
        e.freezeTimer = Math.max(0, e.freezeTimer - dt);
        e.speedMult = 0;
        continue;
      }
      if (e.type === 'spring') updateSpring(e, dt);
      else if (e.type === 'balloon') updateBalloon(e, dt);
      else if (e.type === 'slime' || e.type === 'slimelet') updateSlime(e, dt);
      else if (e.type === 'duck') updateDuck(e, dt);
      else if (e.type === 'block') updateBlock(e, dt);
      else if (e.type === 'mouse') updateMouseEnemy(e, dt);
      else if (e.type === 'cannon') updateCannon(e, dt);
      else if (e.type === 'bouncer') updateBouncer(e, dt);
      else if (e.type === 'laser') updateLaser(e, dt);
      else if (e.type === 'mummy') updateMummy(e, dt);
      else if (e.type === 'shielder') updateShielder(e, dt);
      else if (e.type === 'blinker') updateBlinker(e, dt);
      else if (e.type === 'slingshot') updateSlingshot(e, dt);
      else if (e.type === 'battery') updateBattery(e, dt);
      else if (e.type === 'bubblecrab') updateBubbleCrab(e, dt);
      else if (e.type === 'spiky') updateSpiky(e, dt);
      else if (e.type === 'gacha') updateGacha(e, dt);
      else if (e.type === 'clown') updateClown(e, dt);
      else if (e.type === 'boss') updateBoss(e, dt * (e.affixes && e.affixes.includes('overclock') ? 1.2 : 1));
      if (!e.dead) enemyCollisionWithPlayer(e);
    }
    // light separation so groups stay readable
    const alive = g.enemies.filter((e) => !e.dead && e.type !== 'boss' && !ENEMY_TYPES[e.type].static);
    for (let i = 0; i < alive.length; i += 1) {
      for (let j = i + 1; j < alive.length; j += 1) {
        const a = alive[i];
        const b = alive[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = (a.radius + b.radius) * 0.8;
        if (d > 0.001 && d < min) {
          const push = (min - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }
    // 分离推挤不允许把怪推进障碍物 / 推出边界，推完统一做碰撞收尾（含冻结、无敌帧等本帧未移动的怪）
    for (const e of alive) resolveObstacleCollision(e, e.radius, g.arena.obstacles, activeBounds);
    g.enemies = g.enemies.filter((e) => !e.dead);
  }

  function spawnBossSplit(e) {
    addFloat(e.x, e.y - e.radius - 10, 'SPLIT!', '#B07CE8', 1, 0.8);
    audio.sfx('slime_split', { throttle: 80 });
    for (let i = 0; i < 2; i += 1) {
      const ang = g.rng() * Math.PI * 2;
      const mini = spawnEnemy('slimelet', e.x + Math.cos(ang) * 18, e.y + Math.sin(ang) * 18, {
        scale: g.wavePlan ? g.wavePlan.scale : waveScale(g.wave || 1), elite: false, hpMult: 1.2
      });
      if (mini) mini.invuln = 0.15;
    }
  }

  function updateBullets(dt) {
    const arena = g.arena;
    for (const b of g.bullets) {
      if (!b.active) continue;
      b.prevX = b.x; b.prevY = b.y;
      // 橡皮鸭追踪：缓慢转向最近敌人
      if (b.homing > 0) {
        let best = null;
        let bestD = Infinity;
        for (const e of g.enemies) {
          if (e.dead) continue;
          if (e.type === 'clown' && e.state === 'phase') continue;
          const d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const cur = Math.atan2(b.vy, b.vx);
          let want = Math.atan2(best.y - b.y, best.x - b.x);
          let diff = want - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = b.homing * dt;
          const ang = cur + clamp(diff, -maxTurn, maxTurn);
          const sp = b.speed || Math.hypot(b.vx, b.vy) || 150;
          b.vx = Math.cos(ang) * sp;
          b.vy = Math.sin(ang) * sp;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) {
        if (b.kind === 'gum') gumBurst(b);
        b.active = false;
        continue;
      }
      // arena bounds reflect / die
      let bounced = false;
      if (b.x < activeBounds.left + b.radius) { b.x = activeBounds.left + b.radius; b.vx = Math.abs(b.vx); bounced = true; }
      else if (b.x > activeBounds.right - b.radius) { b.x = activeBounds.right - b.radius; b.vx = -Math.abs(b.vx); bounced = true; }
      if (b.y < activeBounds.top + b.radius) { b.y = activeBounds.top + b.radius; b.vy = Math.abs(b.vy); bounced = true; }
      else if (b.y > activeBounds.bottom - b.radius) { b.y = activeBounds.bottom - b.radius; b.vy = -Math.abs(b.vy); bounced = true; }
      if (bounced) {
        if (b.bounceLeft > 0) {
          b.bounceLeft -= 1;
          spawnParticles(b.x, b.y, 2, [b.color, 'w'], 30);
        } else {
          if (b.kind === 'gum') gumBurst(b);
          b.active = false;
          spawnParticles(b.x, b.y, 3, [b.color, 'w'], 30);
          continue;
        }
      }
      // 障碍物：只有薄荷激光（pierceObstacle）能穿透；幽灵糖不再让子弹穿墙
      if (!b.pierceObstacle) {
        const ob = queryObstacleHit(b.x, b.y, b.radius, arena.obstacles);
        if (ob) {
          if (b.bounceLeft > 0) {
            const prevOutsideX = b.prevX <= ob.x || b.prevX >= ob.x + ob.w;
            const prevOutsideY = b.prevY <= ob.y || b.prevY >= ob.y + ob.h;
            if (prevOutsideX && !prevOutsideY) b.vx = -b.vx;
            else if (prevOutsideY && !prevOutsideX) b.vy = -b.vy;
            else { b.vx = -b.vx; b.vy = -b.vy; }
            b.x = b.prevX; b.y = b.prevY;
            b.bounceLeft -= 1;
            spawnParticles(b.x, b.y, 3, [b.color, 'w'], 36);
            continue;
          }
          if (b.kind === 'gum') gumBurst(b);
          b.active = false;
          spawnParticles(b.x, b.y, 4, [b.color, 'w'], 40);
          continue;
        }
      }
      // 泡泡机蟹的泡泡：挡普通子弹，激光可穿过
      let blockedByBubble = false;
      if (b.kind !== 'laser' && b.kind !== 'splash') {
        for (const eb of g.enemyBullets) {
          if (!eb.active || eb.kind !== 'bubble') continue;
          if (Math.hypot(eb.x - b.x, eb.y - b.y) <= (eb.radius || 8) + b.radius) {
            eb.hp = (eb.hp || 1) - 1;
            spawnParticles(b.x, b.y, 4, ['s', 'w', 'b'], 40);
            if (eb.hp <= 0) {
              eb.active = false;
              audio.sfx('skill_pop', { throttle: 80, pitch: 1.25 });
              spawnParticles(eb.x, eb.y, 8, ['s', 'w', 'b'], 70);
            }
            if (b.kind === 'gum') gumBurst(b);
            b.active = false;
            blockedByBubble = true;
            break;
          }
        }
      }
      if (blockedByBubble) continue;
      // enemy collision
      for (let i = 0; i < g.enemies.length; i += 1) {
        const e = g.enemies[i];
        if (e.dead || (e.invuln > 0 && e.type !== 'boss')) continue;
        if (e.type === 'clown' && e.state === 'phase') continue;
        if (b.hitIds.includes(e.id)) continue;
        const closest = pointSegClosest(e.x, e.y, b.prevX, b.prevY, b.x, b.y);
        if (closest.dist > e.radius + b.radius) continue;
        // 刺刺球玩偶蜷缩时反弹普通子弹（激光不受影响）
        if (e.type === 'spiky' && e.state === 'curl' && b.kind !== 'laser' && b.kind !== 'splash') {
          const eb = alloc(g.enemyBullets);
          if (eb) {
            const ang = Math.atan2(b.y - e.y, b.x - e.x) + (g.rng() - 0.5) * 0.8;
            eb.x = b.x; eb.y = b.y;
            eb.vx = Math.cos(ang) * ((ENEMY_TYPES.spiky.reflectSpeed) || 105);
            eb.vy = Math.sin(ang) * ((ENEMY_TYPES.spiky.reflectSpeed) || 105);
            eb.radius = 3; eb.life = 1.8; eb.damage = 8 * e.damageMult; eb.kind = 'drop'; eb.overObstacle = false;
          }
          b.active = false;
          spawnParticles(b.x, b.y, 5, ['s', 'w', 'y'], 55);
          audio.sfx('armor_break', { throttle: 60, pitch: 1.2 });
          break;
        }
        const def = ENEMY_TYPES[e.type];
        const wx = e.x + (def.weakOffset ? def.weakOffset.x : 0);
        const wy = e.y + (def.weakOffset ? def.weakOffset.y : 0);
        const bSpeed = Math.hypot(b.vx, b.vy) || 1;
        const extLen = e.radius * 2 + (def.weakR || 0);
        const extX = b.x + (b.vx / bSpeed) * extLen;
        const extY = b.y + (b.vy / bSpeed) * extLen;
        const weakDist = pointSegmentDistance(wx, wy, b.prevX, b.prevY, extX, extY);
        const weak = Boolean(def.weakR) && weakDist <= def.weakR + b.radius * 0.6;
        const pStats = g.player.stats;
        const dmgBase = b.damage * (weak ? damageFor(1, true, pStats) : 1);
        const nx = (b.x - e.x) || 0.001;
        const ny = (b.y - e.y) || 0.001;
        const nl = Math.hypot(nx, ny) || 1;
        const knock = weak ? 3.4 : 1.6;
        let armor = (!weak && def.armor) ? def.armor : 1;
        if (e.type === 'boss') armor = !weak ? (e.bossBase === 'block' ? 0.65 : def.armor) : 1;
        if (armor < 1) audio.sfx('block_armor', { throttle: 60 });
        const knockMul = 1 + (b.knockback || 0);
        damageEnemy(e, dmgBase, { x: b.x, y: b.y, weak, source: 'bullet', knockX: (nx / nl) * knock * knockMul, knockY: (ny / nl) * knock * knockMul, armor });
        if (!e.dead) e.hitFlash = 0.12;
        applyBulletElements(e, dmgBase, b);
        // 爆米花机专属：焦糖爆裂
        if (b.explodeChance > 0 && b.kind !== 'laser' && g.rng() < b.explodeChance) {
          const bx = e.x; const by = e.y;
          addRing(bx, by, 18, 'y', 0.22);
          spawnParticles(bx, by, 8, ['y', 'x', 'w'], 75);
          for (const other of g.enemies.slice()) {
            if (other === e || other.dead) continue;
            if (Math.hypot(other.x - bx, other.y - by) <= 16 + other.radius) {
              damageEnemy(other, b.damage * 0.5, { x: other.x, y: other.y, weak: false, source: 'burst', noBurst: true });
            }
          }
        }
        // 薄荷激光专属：折射棱镜
        if (b.kind === 'laser' && b.laserSplash) spawnLaserSplash(b, e);
        b.hitIds.push(e.id);
        if (b.pierceLeft > 0) {
          b.pierceLeft -= 1;
          // 穿透糖针 / 专属穿透：后续每个目标伤害 ×0.8，最低衰减到初始伤害的 40%
          const floor = Math.max(1, (b.baseDamage || b.damage) * 0.4);
          b.damage = Math.max(floor, b.damage * 0.8);
          continue;
        }
        if (b.bounceLeft > 0) {
          b.bounceLeft -= 1;
          const vn = (b.vx * nx + b.vy * ny) / (nl * nl);
          b.vx -= 2 * vn * nx;
          b.vy -= 2 * vn * ny;
          b.x = e.x + (nx / nl) * (e.radius + b.radius + 1.5);
          b.y = e.y + (ny / nl) * (e.radius + b.radius + 1.5);
          spawnParticles(b.x, b.y, 3, ['w', b.color], 34);
          break;
        }
        if (b.kind === 'gum') gumBurst(b);
        b.active = false;
        break;
      }
    }
  }

  function updateBigBubbles(dt) {
    const arena = g.arena;
    for (const b of g.bigBubbles) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      const out = b.x <= activeBounds.left + b.radius || b.x >= activeBounds.right - b.radius || b.y <= activeBounds.top + b.radius || b.y >= activeBounds.bottom - b.radius;
      if (b.life <= 0 || out || queryObstacleHit(b.x, b.y, b.radius, arena.obstacles)) { explodeBubble(b); continue; }
      for (const e of g.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) <= e.radius + b.radius) { explodeBubble(b); break; }
      }
    }
  }

  function updateEnemyBullets(dt) {
    const p = g.player;
    const arena = g.arena;
    for (const b of g.enemyBullets) {
      if (!b.active) continue;
      const prevX = b.x;
      const prevY = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) { b.active = false; continue; }
      const isBounce = b.kind === 'bounce' && (b.bounces || 0) > 0;
      // 弹弹糖：撞墙 / 障碍反弹
      if (isBounce) {
        let hit = false;
        if (b.x < activeBounds.left + b.radius) { b.x = activeBounds.left + b.radius; b.vx = Math.abs(b.vx); hit = true; }
        else if (b.x > activeBounds.right - b.radius) { b.x = activeBounds.right - b.radius; b.vx = -Math.abs(b.vx); hit = true; }
        if (b.y < activeBounds.top + b.radius) { b.y = activeBounds.top + b.radius; b.vy = Math.abs(b.vy); hit = true; }
        else if (b.y > activeBounds.bottom - b.radius) { b.y = activeBounds.bottom - b.radius; b.vy = -Math.abs(b.vy); hit = true; }
        const ob = queryObstacleHit(b.x, b.y, b.radius, arena.obstacles);
        if (ob) {
          const prevOutsideX = prevX <= ob.x || prevX >= ob.x + ob.w;
          const prevOutsideY = prevY <= ob.y || prevY >= ob.y + ob.h;
          if (prevOutsideX && !prevOutsideY) b.vx = -b.vx;
          else if (prevOutsideY && !prevOutsideX) b.vy = -b.vy;
          else { b.vx = -b.vx; b.vy = -b.vy; }
          b.x = prevX; b.y = prevY;
          hit = true;
        }
        if (hit) {
          b.bounces -= 1;
          spawnParticles(b.x, b.y, 2, ['b', 'w'], 30);
          audio.sfx('bouncer_bounce', { throttle: 80, pitch: 1 + (3 - b.bounces) * 0.08 });
          if (b.bounces <= 0 && (b.x <= activeBounds.left + b.radius + 1 || b.x >= activeBounds.right - b.radius - 1 || b.y <= activeBounds.top + b.radius + 1 || b.y >= activeBounds.bottom - b.radius - 1)) {
            b.active = false;
            continue;
          }
        }
      } else if (b.x < activeBounds.left || b.x > activeBounds.right || b.y < activeBounds.top || b.y > activeBounds.bottom) {
        b.active = false;
        spawnParticles(b.x, b.y, 2, ['w', 's'], 24);
        continue;
      }
      // 抛射弹（炮台）可越过障碍物，其余会被障碍挡下
      if (!isBounce && !b.overObstacle && queryObstacleHit(b.x, b.y, b.radius, arena.obstacles)) {
        b.active = false;
        spawnParticles(b.x, b.y, 3, ['w', 's'], 28);
        continue;
      }
      if (p.invuln <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < b.radius + p.radius) {
        b.active = false;
        hurtPlayer(b.damage, { sourceX: b.x, sourceY: b.y });
        spawnParticles(b.x, b.y, 5, ['p', 'y', 'w'], 45);
      }
    }
  }

  function applyPickup(p) {
    const pl = g.player;
    const meta = PICKUP_META[p.kind];
    p.active = false;
    g.stats.pickups += 1;
    if (p.kind === 'strawberry') {
      pl.hp = Math.min(pl.maxHp, pl.hp + meta.heal);
      addFloat(pl.x, pl.y - 14, `+${meta.heal}`, '#7BE0B8', 1, 0.75);
      audio.sfx('pickup_heal', { throttle: 50 });
    } else if (p.kind === 'candy') {
      pl.speedBoostTimer = Math.max(pl.speedBoostTimer, meta.time);
      addFloat(pl.x, pl.y - 14, 'SPEED UP!', '#6ECBFF', 1, 0.75);
      audio.sfx('pickup_candy', { throttle: 50 });
    } else if (p.kind === 'shield') {
      pl.shieldTimer = Math.max(pl.shieldTimer, pl.stats.shieldDuration || meta.shield);
      addFloat(pl.x, pl.y - 14, 'SHIELD!', '#C8F0FF', 1, 0.75);
      audio.sfx('pickup_shield', { throttle: 50 });
    } else if (p.kind === 'pudding') {
      const gain = (meta.charge || 1) * (pl.stats.chargeGain || 1);
      pl.charge = Math.min(pl.chargeNeed, pl.charge + gain);
      addFloat(pl.x, pl.y - 14, `+${gain >= 1.95 ? Math.round(gain) : gain.toFixed(1)} 布丁`, '#FFE066', 1, 0.7);
      audio.sfx('pickup_pudding', { throttle: 45, pitch: 1 + Math.min(0.25, (pl.charge / Math.max(1, pl.chargeNeed)) * 0.25) });
    }
    addRing(p.x, p.y, 12, meta.color, 0.22);
    const colKey = p.kind === 'strawberry' ? 'x' : (p.kind === 'candy' ? 'b' : (p.kind === 'shield' ? 's' : 'y'));
    spawnParticles(p.x, p.y, 5, [colKey, 'w'], 45);
  }

  function updatePickups(dt) {
    const p = g.player;
    const radius = p.stats.pickupRadius || 18;
    for (const pk of g.pickups) {
      if (!pk.active) continue;
      pk.age += dt;
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const dist = Math.hypot(dx, dy) || 1;
      // 全灭后掉落物全部自动飞向主角，保证一定被拾取，不会残留到换图
      if (g.vacuum) {
        const speed = Math.min(260, 150 + pk.age * 60);
        const stepLen = Math.min(dist, speed * dt);
        pk.x += (dx / dist) * stepLen;
        pk.y += (dy / dist) * stepLen;
        if (dist <= radius + 4) applyPickup(pk);
        continue;
      }
      if (pk.age >= pk.life) { pk.active = false; continue; }
      if (dist <= radius + 5) applyPickup(pk);
    }
  }

  function checkChargeFull() {
    if (!g || (g.phase !== 'playing' && g.phase !== 'portal')) return false;
    const p = g.player;
    const need = p.chargeNeed || chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
    if (p.charge + 0.0001 < need) return false;
    p.charge = need;
    openCardModal('supply');
    return true;
  }

  function updateParticles(dt) {
    for (const p of g.particles) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      p.vx *= Math.max(0, 1 - dt * 1.6);
      p.vy *= Math.max(0, 1 - dt * 1.6);
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
    for (const r of g.rings) {
      if (!r.active) continue;
      r.life -= dt;
      const k = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 2 + (r.maxRadius - 2) * k;
      if (r.life <= 0) r.active = false;
    }
    for (const d of g.damageTexts) {
      if (!d.active) continue;
      d.y += d.vy * dt;
      d.vy *= Math.max(0, 1 - dt * 2);
      d.life -= dt;
      if (d.life <= 0) d.active = false;
    }
  }

  function updateWave(dt) {
    const plan = g.wavePlan;
    if (!plan) return;
    if (g.comboTimer > 0) {
      g.comboTimer = Math.max(0, g.comboTimer - dt);
      if (g.comboTimer === 0) g.combo = 0;
    }
    g.waveTime += dt;
    while (g.waveSpawnIndex < plan.spawns.length && g.waveTime >= plan.spawns[g.waveSpawnIndex].at) {
      const sp = plan.spawns[g.waveSpawnIndex];
      g.waveSpawnIndex += 1;
      if (sp.type === 'boss') {
        const cam = g.camera;
        const bx = cam && cam.w < activeWorldW ? clamp(cam.x + cam.w / 2, activeBounds.left + 30, activeBounds.right - 30) : activeWorldW / 2;
        const by = cam && cam.h < activeWorldH
          ? clamp(cam.y + Math.min(116, cam.h * 0.45), activeBounds.top + 24, activeBounds.bottom - 30)
          : 46;
        spawnEnemy('boss', bx, by, {
          tier: sp.tier || Math.floor(g.wave / 10), variant: sp.variant, affixes: plan.bossAffixes || [], scale: plan.scale, elite: false
        });
      } else {
        spawnEnemy(sp.type, undefined, undefined, { elite: sp.elite, scale: plan.scale });
      }
    }
    if (g.banner && g.banner.life > 0) g.banner.life = Math.max(0, g.banner.life - dt);
    const alive = g.enemies.some((e) => !e.dead);
    if (g.waveSpawnIndex >= plan.spawns.length && !alive && !g.boss) {
      g.waveClearDelay += dt;
      if (g.waveClearDelay >= 0.55) finishWave();
    } else {
      g.waveClearDelay = 0;
    }
  }

  function hasActivePickups() {
    for (const pk of g.pickups) if (pk.active) return true;
    return false;
  }

  function updatePortal(dt) {
    if (!g.portal) return;
    g.portal.age += dt;
    // 所有掉落物都飞进主角口袋后才激活传送门
    if (!g.portal.active && !hasActivePickups() && g.portal.age >= 0.35) {
      g.portal.active = true;
      g.portal.age = 0;
      addRing(g.portal.x, g.portal.y, 26, 's', 0.35);
      audio.sfx('portal_ready', { throttle: 100 });
    }
    if (!g.portal.active) return;
    const p = g.player;
    const dist = Math.hypot(p.x - g.portal.x, p.y - g.portal.y);
    if (dist <= g.portal.radius + p.radius) {
      advanceThroughPortal();
    }
  }

  function step(dt) {
    if (!g || (g.phase !== 'playing' && g.phase !== 'portal')) return;
    g.time += dt;
    g.stats.time += dt;
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 18);
    if (g.phase === 'playing') {
      updateUlt(dt);
      updateWave(dt);
      if (g.phase !== 'playing') return;
      updatePlayer(dt);
      if (g.phase !== 'playing') return;
      updateCamera(dt);
      if (g.ultFreeze <= 0) updateEnemies(dt);
      if (g.phase !== 'playing') return;
      updateBullets(dt);
      updateGumZones(dt);
      if (g.ultFreeze <= 0) updateEnemyBullets(dt);
      updateBlasts(dt);
      updateFireBombs(dt);
      updateZaps(dt);
      updateReactions(dt);
      if (g.phase !== 'playing') return;
      updatePickups(dt);
      syncHpBarFeedback();
      if (checkChargeFull()) return;
      updateParticles(dt);
      return;
    }
    // phase === 'portal'：清场后拾取物自动飞向主角、充能满弹卡、走进传送门才换图
    if (g.banner && g.banner.life > 0) g.banner.life = Math.max(0, g.banner.life - dt);
    updateUlt(dt);
    updatePlayer(dt);
    if (g.phase !== 'portal') return;
    updateCamera(dt);
    // 修复：清场后残留子弹继续飞行并自然消失，不再冻结在枪口
    updateBullets(dt);
    updateZaps(dt);
    updateReactions(dt);
    updateParticles(dt);
    updatePickups(dt);
    syncHpBarFeedback();
    if (checkChargeFull()) return;
    updatePortal(dt);
  }

  function syncHpBarFeedback() {
    const p = g && g.player;
    if (!p) return;
    if (p.lastHpShown === undefined) p.lastHpShown = p.hp;
    if (p.hp > p.lastHpShown + 0.01) {
      p.hpBarHeal = Math.max(p.hpBarHeal || 0, 0.45);
      p.hpBarTimer = Math.max(p.hpBarTimer || 0, 2.4);
    }
    p.lastHpShown = p.hp;
  }

  /* ---------------------------- HUD / modals ----------------------------- */

  const hudCache = {};
  function setText(node, key, value) {
    if (!node) return;
    if (hudCache[key] === value) return;
    hudCache[key] = value;
    node.textContent = value;
  }

  // v8 移动端 BOSS 专属血条：登场全程常驻顶部安全区；DNF 延迟白条/受击反馈/阶段变化/多管分段/死亡碎裂收场
  function updateMobileBossHud() {
    if (!el.mboss || !g) return;
    const now = performance.now();
    const b = g.mBoss || (g.mBoss = { wasAlive: false, prevHp: 0, delayedHp: 0, maxHp: 1, name: '', phase: 1, shield: 0, hitUntil: 0, phaseUntil: 0, dyingUntil: 0, lastUpdate: now });
    const dtFrame = b.lastUpdate ? Math.min(0.06, Math.max(0, (now - b.lastUpdate) / 1000)) : 0.016;
    b.lastUpdate = now;
    const boss = g.boss && !g.boss.dead ? g.boss : null;
    if (boss) {
      if (!b.wasAlive || b.maxHp !== boss.maxHp) {
        b.delayedHp = boss.hp;
        b.prevHp = boss.hp;
        b.maxHp = Math.max(1, boss.maxHp);
        b.phase = boss.bossPhase || 1;
        b.dyingUntil = 0;
        b.phaseUntil = 0;
      }
      b.wasAlive = true;
      b.name = boss.bossName || ENEMY_TYPES.boss.name || '糖果巨像';
      b.phase = boss.bossPhase || 1;
      b.shield = Math.max(0, boss.bossShield || 0);
      const hp = Math.max(0, boss.hp);
      if (hp < b.prevHp - 0.01) { b.hitUntil = now + 240; b.phaseUntil = Math.max(b.phaseUntil, now + 80); }
      if (hp > b.delayedHp) b.delayedHp = hp;
      else b.delayedHp = Math.max(hp, b.delayedHp - b.maxHp * 0.42 * dtFrame);
      b.prevHp = hp;
      const pct = Math.max(0, Math.min(100, (hp / b.maxHp) * 100));
      const delayedPct = Math.max(pct, Math.min(100, (b.delayedHp / b.maxHp) * 100));
      el.mboss.hidden = false;
      el.mboss.classList.remove('is-dying');
      el.mboss.classList.toggle('is-hit', now < b.hitUntil);
      el.mboss.classList.toggle('is-phase', now < b.phaseUntil + 560);
      el.mboss.classList.toggle('is-shield', b.shield > 0);
      el.mboss.dataset.phase = String(b.phase);
      setText(el.mbossName, 'mbossName', b.name);
      setText(el.mbossPhase, 'mbossPhase', `阶段 ${b.phase}/3`);
      setText(el.mbossPct, 'mbossPct', `${Math.round(pct)}%`);
      if (el.mbossFill) el.mbossFill.style.width = `${pct}%`;
      if (el.mbossWhite) el.mbossWhite.style.width = `${delayedPct}%`;
      if (el.mbossShield) {
        el.mbossShield.hidden = b.shield <= 0;
        el.mbossShield.style.width = `${Math.max(0, Math.min(100, (b.shield / b.maxHp) * 100))}%`;
      }
      if (el.mbossTubes) {
        const tubeSpan = b.maxHp / el.mbossTubes.length;
        for (let i = 0; i < el.mbossTubes.length; i += 1) {
          const v = Math.max(0, Math.min(1, (hp - tubeSpan * i) / Math.max(1, tubeSpan)));
          el.mbossTubes[i].style.width = `${Math.round(v * 100)}%`;
          el.mbossTubes[i].parentElement.classList.toggle('is-empty', v <= 0);
          el.mbossTubes[i].parentElement.classList.toggle('is-active', v > 0 && v < 1);
        }
      }
      return;
    }
    if (b.wasAlive) {
      b.wasAlive = false;
      b.prevHp = 0;
      b.delayedHp = 0;
      b.hitUntil = 0;
      b.phaseUntil = 0;
      b.dyingUntil = now + 540;
    }
    if (b.dyingUntil && now < b.dyingUntil) {
      el.mboss.hidden = false;
      el.mboss.classList.remove('is-hit', 'is-phase');
      el.mboss.classList.add('is-dying');
      setText(el.mbossName, 'mbossName', b.name || 'BOSS');
      setText(el.mbossPhase, 'mbossPhase', '击破');
      setText(el.mbossPct, 'mbossPct', '0%');
      if (el.mbossFill) el.mbossFill.style.width = '0%';
      if (el.mbossWhite) el.mbossWhite.style.width = '0%';
      if (el.mbossShield) el.mbossShield.hidden = true;
      if (el.mbossTubes) for (const tube of el.mbossTubes) { tube.style.width = '0%'; tube.parentElement.classList.add('is-empty'); tube.parentElement.classList.remove('is-active'); }
      return;
    }
    b.dyingUntil = 0;
    el.mboss.hidden = true;
    el.mboss.classList.remove('is-hit', 'is-phase', 'is-dying', 'is-shield');
  }

  function updateHud() {
    if (!g) return;
    const p = g.player;
    const stats = p.stats;
    rootEl.dataset.phase = g.phase;
    setText(el.wave, 'wave', String(Math.max(1, g.wave)).padStart(2, '0'));
    setText(el.kind, 'kind', g.waveKind === 'boss' ? 'BOSS 波' : (g.waveKind === 'frenzy' ? (g.chaosRule ? '混沌暴走' : '暴走波') : '普通波'));
    el.kind.dataset.kind = g.waveKind;
    const remaining = g.enemies.filter((e) => !e.dead).length + Math.max(0, (g.wavePlan ? g.wavePlan.spawns.length : 0) - g.waveSpawnIndex);
    setText(el.remaining, 'remaining', String(Math.max(0, remaining)));
    setText(el.mWave, 'mWave', String(Math.max(1, g.wave)).padStart(2, '0'));
    setText(el.mRemaining, 'mRemaining', String(Math.max(0, remaining)));
    if (el.combo) {
      const showCombo = (g.combo || 0) >= 2;
      el.combo.hidden = !showCombo;
      if (showCombo) setText(el.combo, 'combo', `连杀 ${g.combo}`);
    }
    const luckTotal = g.luck + (p.stats.luckBonus || 0);
    setText(el.luck, 'luck', `幸运 ${luckTotal}`);
    const scoreText = String(g.stats.score).padStart(6, '0');
    setText(el.score, 'score', scoreText);
    setText(el.mScore, 'mScore', scoreText);
    setText(el.best, 'best', `最佳 W${records.bestWave}`);
    setText(el.readyBest, 'readyBest', `最佳：W${records.bestWave} · ${records.bestScore} 分`);
    const hpPct = Math.round(clamp(p.hp / Math.max(1, p.maxHp), 0, 1) * 100);
    if (el.hpFill) el.hpFill.style.width = `${hpPct}%`;
    if (el.mHpFill) { el.mHpFill.style.width = `${hpPct}%`; el.mHpFill.classList.toggle('is-low', hpPct <= 30); }
    setText(el.hpText, 'hpText', `${Math.ceil(p.hp)}/${p.maxHp}`);
    rootEl.classList.toggle('is-lowhp', p.hp > 0 && p.hp / p.maxHp < 0.3);
    rootEl.dataset.lowhp = records.lowHpGlow ? '1' : '0';
    const need = p.chargeNeed || chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
    const chPct = Math.round(clamp(p.charge / Math.max(1, need), 0, 1) * 100);
    if (el.chargeFill) el.chargeFill.style.width = `${chPct}%`;
    const recoveryMeter = totalCardCount(p.upgrades) >= CARD_HAND_CAP;
    setText(el.chargeText, 'chargeText', recoveryMeter ? `奶油补给 ${Math.floor(p.charge + 0.001)}/${need}` : `${Math.floor(p.charge + 0.001)}/${need} 布丁`);
    setText(el.mCharge, 'mCharge', `${Math.floor(p.charge + 0.001)}/${need}`);
    if (el.chargeBar) {
      el.chargeBar.classList.toggle('is-full', p.charge >= need);
      el.chargeBar.classList.toggle('is-recovery', recoveryMeter);
    }
    const ammoText = `${p.ammo}/${p.magazine}`;
    setText(el.ammo, 'ammo', ammoText);
    setText(el.mAmmo, 'mAmmo', ammoText);
    if (el.ammo) el.ammo.classList.toggle('is-empty', p.ammo <= 0);
    if (el.mAmmo) el.mAmmo.classList.toggle('is-empty', p.ammo <= 0);
    setText(el.reloadText, 'reloadText', p.reloadTimer > 0 ? `换弹 ${p.reloadTimer.toFixed(1)}s` : '');
    if (el.mReload) el.mReload.textContent = p.reloadTimer > 0 ? `${p.reloadTimer.toFixed(1)}s` : '换弹';
    const totalCards = totalCardCount(p.upgrades);
    setText(el.supply, 'supply', `${totalCards}/${CARD_HAND_CAP}`);
    setText(el.mSupply, 'mSupply', `${totalCards}/${CARD_HAND_CAP}`);
    if (el.supply) el.supply.classList.toggle('is-full', totalCards >= CARD_HAND_CAP);
    const weaponName = stats.weaponName || '糖豆速射手枪';
    setText(el.weapon, 'weapon', weaponName);
    setText(el.mWeapon, 'mWeapon', weaponName);
    // 大招能量 / 冷却显示
    const ult = ULTS[g.ultId] || ULTS['sugar-overload'];
    const ultCooling = g.ultCooldown > 0;
    const ultPct = ultCooling ? Math.round((1 - g.ultCooldown / ult.cooldown) * 100) : Math.round(clamp(g.ultEnergy / ult.energyMax, 0, 1) * 100);
    if (el.ultFill) el.ultFill.style.width = `${ultPct}%`;
    if (el.ultBar) {
      el.ultBar.classList.toggle('is-full', !ultCooling && g.ultEnergy >= ult.energyMax);
      el.ultBar.classList.toggle('is-cooling', ultCooling);
    }
    const ultReady = !ultCooling && g.ultEnergy >= ult.energyMax;
    setText(el.ultText, 'ultText', ultCooling ? `冷却 ${Math.ceil(g.ultCooldown)}s` : (ultReady ? '就绪!' : `${Math.floor(g.ultEnergy)}/${ult.energyMax}`));
    if (el.ultBtn) {
      el.ultBtn.classList.toggle('is-ready', ultReady);
      el.ultBtn.classList.toggle('is-cooling', ultCooling);
    }
    setText(el.ultLabel, 'ultLabel', ultCooling ? `${Math.ceil(g.ultCooldown)}s` : (ultReady ? '就绪' : `${Math.floor(g.ultEnergy)}%`));
    if (el.mUltFill) el.mUltFill.style.width = `${ultPct}%`;
    setText(el.mUltLabel, 'mUltLabel', ultCooling ? `${Math.ceil(g.ultCooldown)}s` : (ultReady ? 'READY' : `${Math.floor(g.ultEnergy)}`));
    if (el.ultBtn) {
      el.ultBtn.classList.toggle('is-ready', ultReady);
      el.ultBtn.classList.toggle('is-cooling', ultCooling);
    }
    if (el.ultBtn) {
      el.ultBtn.disabled = !ultReady && !ultCooling ? g.ultEnergy < ult.energyMax : false;
      el.ultBtn.setAttribute('aria-label', ultReady ? '释放大招（已就绪）' : '大招充能中');
    }
    rootEl.classList.remove('hud-dodge-left', 'hud-dodge-right', 'hud-dodge-top-left', 'hud-dodge-top-mid', 'hud-dodge-top-right');
    if (el.readyUltPick) {
      for (const btn of el.readyUltPick.querySelectorAll('[data-ult-pick]')) {
        const active = btn.dataset.ultPick === selectedUltId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    if (el.readyUltDesc && ULTS[selectedUltId]) el.readyUltDesc.textContent = READY_ULT_DESC[selectedUltId] || ULTS[selectedUltId].desc;
    // buffs line
    const buffParts = [];
    if (p.shieldTimer > 0) buffParts.push(`护盾 ${p.shieldTimer.toFixed(1)}s`);
    if (p.speedBoostTimer > 0) buffParts.push(`加速 ${p.speedBoostTimer.toFixed(1)}s`);
    if (g.ultBuffTimer > 0) buffParts.push(`糖分过载 ${g.ultBuffTimer.toFixed(1)}s`);
    if (g.ultWeakTimer > 0) buffParts.push(`虚弱 ${g.ultWeakTimer.toFixed(1)}s`);
    if (g.ultFreeze > 0) buffParts.push(`时停 ${g.ultFreeze.toFixed(1)}s`);
    if (stats.bulletCount > 1) buffParts.push(`双响×${stats.bulletCount - 1}`);
    if (stats.rowCount > 1) buffParts.push(`并排×${stats.rowCount - 1}`);
    if (stats.pierce > 0) buffParts.push(`穿透×${stats.pierce}`);
    if (stats.bounce > 0) buffParts.push(`反弹×${stats.bounce}`);
    if (stats.pellets > 1 && stats.weaponId !== 'duck-homing') buffParts.push(`弹丸×${stats.pellets}`);
    if (stats.ghost) buffParts.push('幽灵穿墙');
    if (stats.autoShield) buffParts.push(`自动盾 ${Math.ceil((stats.autoShieldInterval || 12) - (p.autoShieldTimer || 0))}s`);
    if (stats.gunAwaken) buffParts.push('枪械觉醒');
    const activeBonds = bondStates(p.upgrades).filter((b) => b.level > 0).map((b) => `${b.name}${b.level}`);
    if (activeBonds.length) buffParts.push(`羁绊 ${activeBonds.join('/')}`);
    if (p.specials && p.specials.length) buffParts.push(`天使/恶魔×${p.specials.length}`);
    setText(el.buffs, 'buffs', buffParts.join(' · '));
    // boss bar
    if (g.boss && !g.boss.dead) {
      el.bossBar.hidden = false;
      const affixNames = (g.boss.affixes || []).map((aid) => BOSS_AFFIX_MAP[aid] ? BOSS_AFFIX_MAP[aid].name : aid).join('/');
      const shieldText = g.boss.bossShield > 0 ? ` · 糖壳 ${Math.ceil(g.boss.bossShield)}` : '';
      setText(el.bossName, 'bossName', `${g.boss.bossName || ENEMY_TYPES.boss.name} · 阶段 ${g.boss.bossPhase}${affixNames ? ` · 词缀 ${affixNames}` : ''}${shieldText}`);
      const bp = Math.max(0, Math.round((g.boss.hp / g.boss.maxHp) * 100));
      setText(el.bossPct, 'bossPct', `${bp}%`);
      if (el.bossFill) el.bossFill.style.width = `${bp}%`;
    } else {
      el.bossBar.hidden = true;
    }
    updateMobileBossHud();
    // audio buttons
    setToggle(el.toggleMusic, records.music);
    setToggle(el.toggleSfx, records.sfx);
    setToggle(el.settingMusic, records.music, '背景音乐');
    setToggle(el.settingSfx, records.sfx, '音效');
    setToggle(el.settingShake, records.shakeLevel > 0, '屏幕震动');
    if (el.settingMusic) el.settingMusic.textContent = `背景音乐：${records.music ? '开' : '关'}`;
    if (el.settingSfx) el.settingSfx.textContent = `音效：${records.sfx ? '开' : '关'}`;
    if (el.settingShake) {
      const shakeLabel = records.shakeLevel >= 1 ? '100%' : (records.shakeLevel > 0 ? '50%' : '关闭');
      el.settingShake.textContent = `屏幕震动：${shakeLabel}`;
      el.settingShake.setAttribute('aria-label', `屏幕震动：${shakeLabel}`);
    }
    if (el.settingLowHp) {
      el.settingLowHp.setAttribute('aria-pressed', records.lowHpGlow ? 'true' : 'false');
      el.settingLowHp.classList.toggle('is-off', !records.lowHpGlow);
      el.settingLowHp.textContent = `低血量红光：${records.lowHpGlow ? '开' : '关'}`;
      el.settingLowHp.setAttribute('aria-label', `低血量红光：${records.lowHpGlow ? '开' : '关'}`);
    }
    if (el.settingAutoFire) {
      el.settingAutoFire.textContent = '手机自动锁敌：开';
      el.settingAutoFire.setAttribute('aria-pressed', 'true');
      el.settingAutoFire.disabled = true;
    }
    if (el.settingAimAssist) el.settingAimAssist.textContent = `自动优先威胁：${records.aimAssist ? '开' : '关'}`;
    if (el.settingDamage) el.settingDamage.textContent = `伤害数字：${records.damageDisplay === 'full' ? '完整' : (records.damageDisplay === 'simple' ? '简化' : '关闭')}`;
    if (el.settingMusicVol && !el.settingMusicVol.dataset.dragging) el.settingMusicVol.value = String(Math.round(records.musicVol * 100));
    if (el.settingSfxVol && !el.settingSfxVol.dataset.dragging) el.settingSfxVol.value = String(Math.round(records.sfxVol * 100));
    if (el.settingStickScale && !el.settingStickScale.dataset.dragging) el.settingStickScale.value = String(Math.round(records.stickScale * 100));
    if (el.settingOpacity && !el.settingOpacity.dataset.dragging) el.settingOpacity.value = String(Math.round(records.controlOpacity * 100));
    if (el.musicVolLabel) el.musicVolLabel.textContent = `${Math.round(records.musicVol * 100)}%`;
    if (el.sfxVolLabel) el.sfxVolLabel.textContent = `${Math.round(records.sfxVol * 100)}%`;
    if (el.stickScaleLabel) el.stickScaleLabel.textContent = `${Math.round(records.stickScale * 100)}%`;
    if (el.opacityLabel) el.opacityLabel.textContent = `${Math.round(records.controlOpacity * 100)}%`;
    if (el.readyContractPick) {
      for (const btn of el.readyContractPick.querySelectorAll('[data-contract-pick]')) {
        const active = btn.dataset.contractPick === selectedContractId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    if (el.contractDesc && CONTRACTS[selectedContractId]) el.contractDesc.textContent = CONTRACTS[selectedContractId].desc;
    // P2 动态音频：Boss 战 / 低血量 / 糖分过载时叠鼓点
    const intense = Boolean((g.boss && !g.boss.dead) || (p.hp > 0 && p.hp / p.maxHp < 0.3) || g.ultBuffTimer > 0);
    audio.setIntensity(intense ? 1 : 0);
    if (el.ready) el.ready.hidden = g.phase !== 'ready';
  }

  function setToggle(node, on, label) {
    if (!node) return;
    node.setAttribute('aria-pressed', on ? 'true' : 'false');
    node.classList.toggle('is-off', !on);
    if (node === el.toggleMusic || node === el.toggleSfx) node.classList.toggle('is-on', on);
    if (label) node.setAttribute('aria-label', `${label}：${on ? '开' : '关'}`);
  }

  function openWeaponModal() {
    const order = shuffle(WEAPON_LIST, g.rng).slice(0, 3);
    el.weaponCards.innerHTML = order.map((wid) => {
      const w = WEAPONS[wid];
      const rangeLabel = w.rangeLabel || '中';
      const rateLabel = w.rateLabel || '中';
      return `<button type="button" class="mod-toybox-card mod-toybox-weapon-card" data-weapon-id="${wid}" style="--family-color:${FAMILY_META.weapon.color};--rarity-color:#6ECBFF">
        <span class="mod-toybox-card-top">
          <span class="mod-toybox-card-icon">${iconSvg(WEAPON_ICON[wid])}</span>
          <span class="mod-toybox-card-family">${w.label}</span>
          <span class="mod-toybox-card-stars">主武器</span>
        </span>
        <span class="mod-toybox-card-name">${w.name}</span>
        <span class="mod-toybox-card-effect">${w.desc}</span>
        <span class="mod-toybox-card-stack">伤害 ${w.damage} · 射速 ${w.fireInterval}s · 弹匣 ${w.magazine} · 射程 ${rangeLabel} / 射速 ${rateLabel}</span>
        <span class="mod-toybox-card-cta">选它开局</span>
      </button>`;
    }).join('');
    el.weaponModal.hidden = false;
  }

  function openCardModal(mode = 'supply', modalOptions = {}) {
    if (el.cardModal) { el.cardModal.hidden = true; el.cardModal.classList.remove('is-reveal'); }
    g.cardMode = mode;
    if (g.phase !== 'card') g.cardReturnPhase = g.phase === 'portal' ? 'portal' : 'playing';
    g.recoveryMode = cardCapReached(g.player.upgrades);
    const reroll = Boolean(modalOptions.reroll);
    if (!reroll && !g.recoveryMode) g.supplyOffers = (g.supplyOffers || 0) + 1;
    const guaranteedRelated = !reroll && !g.recoveryMode && g.supplyOffers > 0 && g.supplyOffers % 5 === 0;
    const luckTotal = g.luck + (g.player.stats.luckBonus || 0);
    g.choices = rollCardChoices(g.rng, g.player.upgrades, { luck: luckTotal, weaponId: g.player.weaponId, guaranteedRelated });
    const recovery = g.recoveryMode;
    const need = g.player.chargeNeed || chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
    el.cardKicker.textContent = recovery ? 'SUPPLY STATION' : 'SUPPLY DROP';
    el.cardTitle.textContent = recovery ? '补给已满 · 恢复补给三选一' : '充能满格 · 糖果券三选一';
    el.cardNote.textContent = recovery
      ? `本轮补给已达上限 ${CARD_HAND_CAP}/${CARD_HAND_CAP}，本次改为恢复补给（第 ${(g.player.recoveryCount || 0) + 1} 档，需求 ${need} 布丁），不占上限。`
      : `充能布丁 ${Math.floor(g.player.charge)}/${need} 充满触发 · 补给 ${totalCardCount(g.player.upgrades)}/${CARD_HAND_CAP} · 幸运 ${luckTotal}${guaranteedRelated ? ' · 本轮保底当前枪械相关卡' : ''}`;
    if (el.cardReroll) {
      el.cardReroll.disabled = Boolean(g.freeRerollUsed);
      el.cardReroll.textContent = g.freeRerollUsed ? '重抽已用完' : '免费重抽（每局 1 次）';
    }
    el.cardList.innerHTML = g.choices.map((choice, idx) => {
      const card = recovery ? RECOVERY_MAP[choice.cardId] : CARD_MAP[choice.cardId];
      const fam = FAMILY_META[card.family] || FAMILY_META.utility;
      if (recovery) {
        return `<button type="button" class="mod-toybox-card mod-toybox-card-recovery" data-card-idx="${idx}" data-card-id="${card.id}" data-recovery="1" style="--family-color:${fam.color};--rarity-color:#FFF8E8">
          <span class="mod-toybox-card-top">
            <span class="mod-toybox-card-icon">${iconSvg(card.icon)}</span>
            <span class="mod-toybox-card-family">${fam.label}</span>
            <span class="mod-toybox-card-stars">恢复</span>
          </span>
          <span class="mod-toybox-card-name">${card.name}</span>
          <span class="mod-toybox-card-effect">${card.effectText}</span>
          <span class="mod-toybox-card-stack">恢复补给 · 不占补给上限</span>
          <span class="mod-toybox-card-cta">立即补给</span>
        </button>`;
      }
      const rarity = RARITIES[choice.rarity] || RARITIES.common;
      const owned = g.player.upgrades[card.id]?.count || 0;
      const nextCount = owned + 1;
      const activated = bondPreview(g.player.upgrades, card);
      let bondText = '';
      if (activated.length) {
        bondText = `将激活羁绊：${activated.map((x) => x.split('：')[0]).join(' / ')}`;
      } else {
        const related = new Set([...cardBonds(card), ...(GHOST_TEA_CARDS.includes(card.id) ? ['ghost-tea'] : [])]);
        const states = bondStates(g.player.upgrades).filter((b) => related.has(b.id));
        const parts = [];
        for (const st of states) {
          const next = st.thresholds.find((th) => th.count > st.count);
          if (next) parts.push(`${st.name} ${st.count + 1}/${next.count}`);
        }
        if (parts.length) bondText = `羁绊进度：${parts.join(' · ')}`;
      }
      const bondHtml = bondText ? `<span class="mod-toybox-card-bond">${bondText}</span>` : '';
      const exclHtml = card.exclusive ? `<span class="mod-toybox-card-exclusive">${(WEAPONS[card.exclusive] || {}).name || ''} 专属</span>` : '';
      return `<button type="button" class="mod-toybox-card${card.exclusive ? ' is-exclusive' : ''}" data-card-idx="${idx}" data-card-id="${card.id}" style="--family-color:${fam.color};--rarity-color:${rarity.color}">
        <span class="mod-toybox-card-top">
          <span class="mod-toybox-card-icon">${iconSvg(card.icon)}</span>
          <span class="mod-toybox-card-family">${exclHtml || fam.label}</span>
          <span class="mod-toybox-card-stars">${'★'.repeat(rarity.stars)}${'☆'.repeat(4 - rarity.stars)}</span>
        </span>
        <span class="mod-toybox-card-rarity">${rarity.label.toUpperCase()}</span>
        <span class="mod-toybox-card-name">${card.name}</span>
        <span class="mod-toybox-card-effect">${card.effectText(choice.value)}</span>
        <span class="mod-toybox-card-stack">${owned > 0 ? `已拥有 ${owned}/${card.max} · 拿取后 ${nextCount}/${card.max}` : `0/${card.max} · 拿取后 1/${card.max}`}</span>
        ${bondHtml}
        <span class="mod-toybox-card-cta">拿取糖果券</span>
      </button>`;
    }).join('');
    g.phase = 'card';
    cancelLoop();
    audio.setActive(false);
    if (cardRevealTimerId) { clearTimeout(cardRevealTimerId); cardRevealTimerId = 0; }
    const revealCardModal = () => {
      cardRevealTimerId = 0;
      if (!g || g.phase !== 'card') return;
      el.cardModal.hidden = false;
      el.cardModal.classList.remove('is-reveal');
      if (el.levelUp) el.levelUp.hidden = true;
      // 弹卡误触保护：淡入后再给 420ms 锁定期；若打开时仍按着射击/摇杆，必须先松手再点
      g.cardLockUntil = performance.now() + 420;
      g.cardNeedsRelease = Boolean(pointerState.mouseDown || el.sticks.aim.active || el.sticks.move.active);
      if (el.cardList) el.cardList.classList.add('is-locked');
      if (cardLockTimerId) clearTimeout(cardLockTimerId);
      cardLockTimerId = window.setTimeout(() => {
        cardLockTimerId = 0;
        if (el.cardList) el.cardList.classList.remove('is-locked');
      }, 420);
      void el.cardModal.offsetWidth;
      el.cardModal.classList.add('is-reveal');
      updateHud();
      renderer.draw(g);
    };
    if (reroll) {
      revealCardModal();
      return;
    }
    // v8 升级节奏：先显示 LEVEL UP 像素提示与光环，约 0.68s 后再缓慢淡入三选一卡片
    g.cardLockUntil = performance.now() + 1200;
    g.cardNeedsRelease = true;
    if (el.cardList) el.cardList.classList.add('is-locked');
    const p = g.player;
    if (el.levelUp) {
      const cam = g.camera;
      const lx = cam && cam.w > 0 ? ((p.x - cam.x) / cam.w) * 100 : 50;
      const ly = cam && cam.h > 0 ? ((p.y - cam.y) / cam.h) * 100 : 50;
      el.levelUp.style.left = `${Math.max(14, Math.min(86, lx))}%`;
      el.levelUp.style.top = `${Math.max(18, Math.min(84, ly - 12))}%`;
      el.levelUp.hidden = false;
      el.levelUp.classList.remove('is-play');
      void el.levelUp.offsetWidth;
      el.levelUp.classList.add('is-play');
    }
    addRing(p.x, p.y, 26, 'y', 0.45);
    spawnParticles(p.x, p.y, 12, ['y', 'c', 'w'], 70);
    updateHud();
    renderer.draw(g);
    cardRevealTimerId = window.setTimeout(revealCardModal, 680);
  }

  function openSpecialModal() {
    if (!g) return;
    const p = g.player;
    g.specialChoices = rollSpecialChoices(g.rng, p.specials || []);
    if (!g.specialChoices.length) {
      // 神魔契约已满或卡池已拿完：自动转为奶油大餐奖励
      grantSpecialSkipReward();
      return;
    }
    const info = specialCapInfo(p.specials || []);
    if (el.specialNote) el.specialNote.textContent = `神魔契约 ${info.total}/${SPECIAL_CAPS.total}（天使 ${info.angel}/${SPECIAL_CAPS.angel} · 恶魔 ${info.demon}/${SPECIAL_CAPS.demon}），同卡仅 1 次，不占 12 张补给上限。`;
    g.cardReturnPhase = g.phase === 'portal' ? 'portal' : 'playing';
    el.specialList.innerHTML = g.specialChoices.map((choice, idx) => {
      const card = SPECIAL_MAP[choice.cardId];
      if (!card) return '';
      const fam = SPECIAL_FAMILY_META[card.kind] || SPECIAL_FAMILY_META.angel;
      return `<button type="button" class="mod-toybox-card mod-toybox-special-card mod-toybox-special-${card.kind}" data-special-idx="${idx}" data-special-id="${card.id}" style="--family-color:${fam.color};--rarity-color:${fam.color}">
        <span class="mod-toybox-card-top">
          <span class="mod-toybox-card-icon">${iconSvg(card.icon)}</span>
          <span class="mod-toybox-card-family">${fam.label}</span>
          <span class="mod-toybox-card-stars">${'★'.repeat(4)}</span>
        </span>
        <span class="mod-toybox-card-rarity">${fam.label.toUpperCase()} · ${card.tag}</span>
        <span class="mod-toybox-card-name">${card.name}</span>
        <span class="mod-toybox-card-effect">${card.effectText}</span>
        <span class="mod-toybox-card-stack">额外奖励 · 不占补给上限</span>
        <span class="mod-toybox-card-cta">${card.kind === 'angel' ? '接受祝福' : '签下契约'}</span>
      </button>`;
    }).join('');
    el.specialModal.hidden = false;
    g.phase = 'special';
    cancelLoop();
    audio.setActive(false);
    updateHud();
  }

  function pickSpecial(index) {
    if (!g || g.phase !== 'special') return;
    const choice = g.specialChoices[index];
    if (!choice) return;
    const card = SPECIAL_MAP[choice.cardId];
    if (!card) return;
    const p = g.player;
    if (!canTakeSpecial(p.specials || [], card.id)) {
      addFloat(p.x, p.y - 20, '神魔契约已满!', '#FF8A3D', 1, 0.8);
      audio.sfx('deny', { throttle: 120 });
      return;
    }
    p.specials = (p.specials || []).concat(choice.cardId);
    g.specialPicked += 1;
    recordCodex('specials', card.id);
    recalcPlayerStatsAfterCard('');
    if (card.id === 'angel-fountain') {
      const heal = Math.round(p.maxHp * 0.5);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      addFloat(p.x, p.y - 14, `+${heal}`, '#FF8FA8', 2, 0.9);
    }
    addRing(p.x, p.y, 22, card.kind === 'angel' ? 'y' : 'x', 0.35);
    spawnParticles(p.x, p.y, 14, card.kind === 'angel' ? ['y', 'w', 'c'] : ['x', 'u', 'w'], 80);
    addFloat(p.x, p.y - 22, card.name, card.kind === 'angel' ? '#FFF3B0' : '#FF7A7A', 1, 1.0);
    audio.sfx(card.kind === 'angel' ? 'angel_pick' : 'demon_pick');
    el.specialModal.hidden = true;
    g.specialChoices = [];
    g.pendingSpecial = false;
    g.phase = g.cardReturnPhase === 'portal' && g.portal ? 'portal' : 'playing';
    audio.unlock();
    audio.setActive(true);
    ensureLoop();
    updateHud();
  }

  function grantSpecialSkipReward() {
    if (!g) return;
    const p = g.player;
    const heal = Math.round(p.maxHp * 0.25);
    p.hp = Math.min(p.maxHp, p.hp + heal);
    const ult = currentUlt();
    g.ultEnergy = Math.min(ult.energyMax, (g.ultEnergy || 0) + 20);
    addFloat(p.x, p.y - 22, `奶油大餐 +${heal} / 能量+20`, '#FFF3B0', 1, 1.1);
    addRing(p.x, p.y, 24, 'y', 0.35);
    audio.sfx('pickup_heal', { throttle: 80 });
    g.specialChoices = [];
    g.pendingSpecial = false;
    if (g.phase === 'special') {
      el.specialModal.hidden = true;
      g.phase = g.cardReturnPhase === 'portal' && g.portal ? 'portal' : 'playing';
      audio.unlock();
      audio.setActive(true);
      ensureLoop();
    }
    updateHud();
  }

  function pickSpecialSkip() {
    if (!g || g.phase !== 'special') return;
    grantSpecialSkipReward();
  }

  function recalcPlayerStatsAfterCard(cardId) {
    const p = g.player;
    const oldMax = p.maxHp;
    const oldMag = p.magazine;
    const stats = computeStats(p.upgrades, p.weaponId, p.specials || []);
    applyContractToStats(stats);
    p.stats = stats;
    p.maxHp = stats.maxHp;
    p.magazine = stats.magazine;
    if (stats.maxHp > oldMax) p.hp = Math.min(p.maxHp, p.hp + (stats.maxHp - oldMax));
    else if (stats.maxHp < oldMax) p.hp = Math.max(1, Math.min(p.hp, p.maxHp));
    if (cardId === 'berry-cake') p.hp = Math.min(p.maxHp, p.hp + 25);
    if (stats.magazine > oldMag) p.ammo = Math.min(p.magazine, p.ammo + (stats.magazine - oldMag));
    p.ammo = Math.min(p.ammo, p.magazine);
    p.reloadTotal = stats.reloadTime;
    p.chargeNeed = chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
    for (const st of bondStates(p.upgrades)) recordCodexBond(st.id, st.count);
  }

  function pickCard(index) {
    if (!g || g.phase !== 'card') return;
    if (performance.now() < (g.cardLockUntil || 0) || g.cardNeedsRelease) return;
    const choice = g.choices[index];
    if (!choice) return;
    const p = g.player;
    const wasRecovery = Boolean(choice.recovery || g.recoveryMode);
    if (wasRecovery) {
      p.recoveryCount = (p.recoveryCount || 0) + 1;
      const card = RECOVERY_MAP[choice.cardId];
      if (!card) return;
      if (card.id === 'refill-heal') {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * card.healPct));
        addFloat(p.x, p.y - 14, `+${Math.round(p.maxHp * card.healPct)}`, '#FF8FA8', 1, 0.8);
        audio.sfx('pickup_heal');
      } else if (card.id === 'refill-shield') {
        p.shieldTimer = Math.max(p.shieldTimer, card.shield);
        addFloat(p.x, p.y - 14, 'SHIELD!', '#C8F0FF', 1, 0.8);
        audio.sfx('pickup_shield');
      } else if (card.id === 'refill-speed') {
        p.speedBoostTimer = Math.max(p.speedBoostTimer, card.speed || 5);
        addFloat(p.x, p.y - 14, 'SPEED UP!', '#6ECBFF', 1, 0.8);
        audio.sfx('pickup_candy');
      } else if (card.id === 'refill-ammo') {
        p.ammo = p.magazine;
        p.reloadTimer = 0;
        addFloat(p.x, p.y - 14, 'AMMO FULL!', '#FFE066', 1, 0.8);
        audio.sfx('reload_done');
      }
    } else {
      const pickedCard = CARD_MAP[choice.cardId];
      const activated = pickedCard ? bondPreview(p.upgrades, pickedCard) : [];
      const nextUpgrades = applyCardPick(p.upgrades, choice);
      p.upgrades = nextUpgrades;
      g.stats.cardsPicked += 1;
      recordCodex('cards', choice.cardId);
      recalcPlayerStatsAfterCard(choice.cardId);
      if (p.stats.supplyHealPct > 0 && p.hp > 0) {
        const heal = Math.max(1, Math.round(p.maxHp * p.stats.supplyHealPct));
        p.hp = Math.min(p.maxHp, p.hp + heal);
        addFloat(p.x, p.y - 18, `+${heal}`, '#FFF3B0', 1, 0.8);
      }
      if (activated.length) {
        addFloat(p.x, p.y - 26, `BOND! ${activated[0].split('：')[0]}`, '#FFD15C', 1, 1.2);
        addRing(p.x, p.y, 24, 'y', 0.35);
        audio.sfx('frenzy_start', { throttle: 100, pitch: 1.2 });
      } else {
        audio.sfx('card_pick');
      }
    }
    // 拿卡后清空当前充能条，下一张所需布丁数随已拿卡数增加
    p.charge = 0;
    p.chargeReadyPlayed = false;
    p.chargeNeed = chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
    el.cardModal.hidden = true;
    el.cardModal.classList.remove('is-reveal');
    if (el.levelUp) el.levelUp.hidden = true;
    p.hpBarTimer = Math.max(p.hpBarTimer || 0, 2.4);
    g.choices = [];
    g.recoveryMode = false;
    g.phase = g.cardReturnPhase === 'portal' && g.portal ? 'portal' : 'playing';
    audio.unlock();
    audio.setActive(true);
    ensureLoop();
    updateHud();
    if (g.phase === 'portal') renderer.draw(g);
  }

  function pauseCardsHtml() {
    const p = g.player;
    const list = describeUpgrades(p.upgrades);
    const specials = describeSpecials(p.specials || []);
    const parts = [];
    if (!list.length && !specials.length) {
      return '<span class="mod-toybox-build-empty">本局还没拿到补给卡：击败敌人捡充能布丁，充满后弹出三选一。</span>';
    }
    for (const sp of specials) {
      parts.push(`<span class="mod-toybox-build-chip mod-toybox-build-special" style="--chip-color:${sp.color}">${sp.name}×${sp.count}</span>`);
    }
    for (const u of list) {
      parts.push(`<span class="mod-toybox-build-chip" style="--chip-color:${u.color}">${u.name} ${u.count}/${u.max}</span>`);
    }
    const bondParts = bondStates(p.upgrades).filter((b) => b.count > 0).map((b) => `<span class="mod-toybox-build-chip mod-toybox-bond-chip" style="--chip-color:${b.color}">${b.name} ${b.count}${b.level > 0 ? ` · ${b.level}阶` : ''}</span>`);
    const cardsHead = `<div class="mod-toybox-build-title">已选补给卡 ${totalCardCount(p.upgrades)}/${CARD_HAND_CAP}${specials.length ? ` · 神魔契约 ${specialCapInfo(p.specials || []).total}/${SPECIAL_CAPS.total}` : ''}</div>`;
    const bondsHtml = bondParts.length ? `<div class="mod-toybox-build-section"><div class="mod-toybox-build-title">卡片羁绊</div><div class="mod-toybox-pause-chips">${bondParts.join('')}</div></div>` : '';
    return `<div class="mod-toybox-build-section"><div class="mod-toybox-build-head">${cardsHead}</div><div class="mod-toybox-pause-chips">${parts.join('')}</div></div>${bondsHtml}`;
  }

  function disarmPauseMinor() {
    restartArmed = false;
    quitArmed = false;
    if (restartArmTimer) { clearTimeout(restartArmTimer); restartArmTimer = 0; }
    if (quitArmTimer) { clearTimeout(quitArmTimer); quitArmTimer = 0; }
    if (el.restartBtn) {
      el.restartBtn.classList.remove('is-armed');
      el.restartBtn.textContent = '重新开始';
      el.restartBtn.removeAttribute('data-armed');
    }
    if (el.quitBtn) {
      el.quitBtn.classList.remove('is-armed');
      el.quitBtn.textContent = '返回准备';
      el.quitBtn.removeAttribute('data-armed');
    }
  }

  function setPauseTab(tab) {
    pauseTab = tab === 'settings' ? 'settings' : 'build';
    for (const btn of el.pauseTabs) {
      const active = btn.dataset.pauseTab === pauseTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    for (const pane of el.pausePanes) {
      const active = pane.dataset.pausePane === pauseTab;
      pane.hidden = !active;
    }
    if (el.pauseBody) el.pauseBody.scrollTop = 0;
    if (el.pauseCards) el.pauseCards.scrollTop = 0;
  }

  function openPauseModal(auto = false) {
    disarmPauseMinor();
    setPauseTab('build');
    el.pauseModal.hidden = false;
    el.pauseSub.textContent = auto ? '窗口失去焦点，已自动暂停。' : '糖豆工坊暂时停工。';
    if (el.pauseCards) el.pauseCards.innerHTML = pauseCardsHtml();
    updateHud();
  }

  function pauseGame(auto = false) {
    if (!g || (g.phase !== 'playing' && g.phase !== 'portal')) return;
    g.prePausePhase = g.phase;
    g.phase = 'paused';
    g.pauseReason = auto ? 'blur' : 'manual';
    cancelLoop();
    audio.setActive(false);
    openPauseModal(auto);
    renderer.draw(g);
    updateHud();
  }

  function resumeGame() {
    if (!g || g.phase !== 'paused') return;
    g.phase = g.prePausePhase || 'playing';
    g.prePausePhase = null;
    g.pauseReason = null;
    el.pauseModal.hidden = true;
    audio.unlock();
    audio.setActive(true);
    if (g.waveKind === 'frenzy') audio.setBgm('frenzy');
    else if (g.waveKind === 'boss') audio.setBgm('boss');
    else audio.setBgm('normal');
    ensureLoop();
    updateHud();
  }

  function quitToReady() {
    cancelLoop();
    audio.setBgm('');
    disarmPauseMinor();
    el.pauseModal.hidden = true;
    el.cardModal.hidden = true;
    el.specialModal.hidden = true;
    el.weaponModal.hidden = true;
    el.resultModal.hidden = true;
    if (el.codexModal) el.codexModal.hidden = true;
    leaveExpandedLayout();
    resetRun('peashooter');
    g.phase = 'ready';
    updateHud();
    applyStageScale();
    renderer.draw(g);
    restoreReadyScroll();
  }

  function restartCurrentRun() {
    if (!g || g.phase !== 'paused') return;
    const wid = WEAPONS[g.player.weaponId] ? g.player.weaponId : 'peashooter';
    cancelLoop();
    disarmPauseMinor();
    el.pauseModal.hidden = true;
    resetRun(wid);
    g.phase = 'playing';
    audio.unlock();
    audio.setBgm('normal');
    audio.sfx('card_pick');
    ensureExpandedLayout();
    startWave(1);
    ensureLoop();
    updateHud();
    renderer.draw(g);
  }

  function openResultModal() {
    if (!g.result) return;
    const r = g.result;
    el.resultSub.textContent = `到达第 ${r.wave} 波（${r.kind === 'boss' ? 'BOSS' : (r.kind === 'frenzy' ? '暴走' : '普通')}）· 武器：${r.weaponName}${r.isBestScore ? ' · 新纪录！' : ''}`;
    const cells = [
      ['到达波数', `W${r.wave}`],
      ['得分', String(r.score)],
      ['存活时间', formatTime(r.time)],
      ['击杀', String(r.kills)],
      ['命中率', `${r.accuracy}%`],
      ['弱点暴击', String(r.crits)],
      ['拾取物', String(r.pickups)],
      ['补给卡', `${r.cardsPicked} 张`],
      ['天使/恶魔', `${r.specialPicked || 0} 张`],
      ['Boss 击破', String(r.bossKills)],
      ['释放大招', `${r.ultsUsed || 0} 次`],
      ['幸运等级', `Lv${r.luck}`]
    ];
    el.resultStats.innerHTML = cells.map(([label, value]) => `<div class="mod-toybox-stat"><span>${label}</span><b>${value}</b></div>`).join('');
    const chipParts = [];
    for (const sp of (r.specialsList || [])) {
      chipParts.push(`<span class="mod-toybox-build-chip mod-toybox-build-special" style="--chip-color:${sp.color}">${sp.name}×${sp.count}</span>`);
    }
    for (const u of r.upgradesList) {
      chipParts.push(`<span class="mod-toybox-build-chip" style="--chip-color:${u.color}">${u.name} ${u.count}/${u.max}</span>`);
    }
    const chips = chipParts.length ? chipParts.join('') : '<span class="mod-toybox-build-empty">本局还没拿到补给卡</span>';
    el.resultBuild.innerHTML = `<span class="mod-toybox-build-title">本局构筑</span>${chips}`;
    el.resultModal.hidden = false;
  }

  /* ---------------------------- Input ------------------------------------ */

function codexSummaryHtml() {
    const cardTotal = CARDS.length + SPECIAL_CARDS.length;
    const cardOwned = CARDS.filter((c) => codex.cards[c.id]).length + SPECIAL_CARDS.filter((c) => codex.specials[c.id]).length;
    const weaponOwned = WEAPON_LIST.filter((id) => codex.weapons[id]).length;
    const ultOwned = ULT_LIST.filter((id) => codex.ults[id]).length;
    const bondOwned = BONDS.filter((b) => (codex.bonds[b.id] || 0) > 0).length;
    const enemyIds = Object.keys(ENEMY_TYPES).filter((k) => !ENEMY_TYPES[k].boss);
    const enemyOwned = enemyIds.filter((id) => codex.enemies[id]).length;
    const bossIds = BOSS_VARIANTS.map((v) => v.id);
    const bossOwned = bossIds.filter((id) => codex.bosses[id]).length;
    const elementOwned = ELEMENT_META.filter((el) => (codex.elements || {})[el.id]).length;
    return `已收集：卡片 ${cardOwned}/${cardTotal} · 枪械 ${weaponOwned}/${WEAPON_LIST.length} · 大招 ${ultOwned}/${ULT_LIST.length} · 羁绊 ${bondOwned}/${BONDS.length} · 元素 ${elementOwned}/${ELEMENT_META.length} · 敌人 ${enemyOwned}/${enemyIds.length} · Boss ${bossOwned}/${bossIds.length}`;
  }

  function renderCodex() {
    if (!el.codexBody) return;
    el.codexSummary.textContent = codexSummaryHtml();
    for (const tab of el.codexTabs) tab.classList.toggle('is-active', tab.dataset.codexTab === codexTab);
    const items = [];
    if (codexTab === 'cards') {
      for (const card of CARDS) {
        const count = codex.cards[card.id] || 0;
        const fam = FAMILY_META[card.family] || FAMILY_META.utility;
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:${fam.color}">
          <span class="mod-toybox-codex-icon">${iconSvg(card.icon)}</span>
          <div><b>${card.name}${card.exclusive ? ` <em>${(WEAPONS[card.exclusive] || {}).name || ''}专属</em>` : ''}</b>
          <p>${card.effectText(card.base || 1)}</p>
          <small>${count ? `已获得 ${count} 次` : '未获得'} · 叠加上限 ${card.max}</small></div>
        </div>`);
      }
      for (const sp of SPECIAL_CARDS) {
        const count = codex.specials[sp.id] || 0;
        const fam = SPECIAL_FAMILY_META[sp.kind] || SPECIAL_FAMILY_META.angel;
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:${fam.color}">
          <span class="mod-toybox-codex-icon">${iconSvg(sp.icon)}</span>
          <div><b>${sp.name} <em>${fam.label}</em></b>
          <p>${sp.effectText}</p>
          <small>${count ? `已获得 ${count} 次` : '未获得'} · Boss 额外奖励</small></div>
        </div>`);
      }
    } else if (codexTab === 'weapons') {
      for (const wid of WEAPON_LIST) {
        const w = WEAPONS[wid];
        const count = codex.weapons[wid] || 0;
        const excl = EXCLUSIVE_CARDS.filter((c) => c.exclusive === wid).map((c) => c.name).join(' / ');
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:#6ECBFF">
          <span class="mod-toybox-codex-icon">${iconSvg(WEAPON_ICON[wid])}</span>
          <div><b>${w.name} <em>${w.label}</em></b>
          <p>${w.desc}</p>
          <small>伤害 ${w.damage} · 间隔 ${w.fireInterval}s · 弹匣 ${w.magazine} · 弹速 ${w.bulletSpeed} · 专属卡：${excl}</small>
          <small>${count ? `已选用 ${count} 次` : '未选用'}</small></div>
        </div>`);
      }
    } else if (codexTab === 'ults') {
      for (const uid of ULT_LIST) {
        const ult = ULTS[uid];
        const count = codex.ults[uid] || 0;
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:#FFD15C">
          <span class="mod-toybox-codex-icon">${iconSvg(ult.icon || 'bolt')}</span>
          <div><b>${ult.name} <em>${ult.label}</em></b>
          <p>${ult.desc}</p>
          <small>冷却 ${ult.cooldown}s · 能量上限 ${ult.energyMax} · 释放 ${count} 次</small></div>
        </div>`);
      }
    } else if (codexTab === 'bonds') {
      for (const bond of BONDS) {
        const count = Math.max(codex.bonds[bond.id] || 0, 0);
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:${bond.color}">
          <span class="mod-toybox-codex-icon">${iconSvg('armor')}</span>
          <div><b>${bond.name}</b>
          <p>${bond.thresholds.map((th) => `${th.count} 件：${th.desc}`).join('；')}</p>
          <small>历史最高收集 ${count} 件</small></div>
        </div>`);
      }
    } else if (codexTab === 'elements') {
      for (const elMeta of ELEMENT_META) {
        const seen = Boolean((codex.elements || {})[elMeta.id]);
        const isReaction = Boolean(elMeta.formula);
        items.push(`<div class="mod-toybox-codex-item${seen ? '' : ' is-locked'}" style="--family-color:${elMeta.color}">
          <span class="mod-toybox-codex-icon">${iconSvg(elMeta.icon)}</span>
          <div><b>${seen ? elMeta.name : '？？？'} <em>${isReaction ? `元素反应 · ${elMeta.formula}` : '基础元素'}</em></b>
          <p>${seen ? elMeta.desc : '尚未发现：拿到对应元素卡并在战斗里触发一次即可解锁。'}</p>
          <small>${seen ? '已发现' : '未发现'} · ${isReaction ? '同一敌人反应内置冷却 0.5 秒' : '元素效果带独立内置冷却'}</small></div>
        </div>`);
      }
    } else if (codexTab === 'enemies') {
      for (const id of Object.keys(ENEMY_TYPES)) {
        const def = ENEMY_TYPES[id];
        if (def.boss) continue;
        const count = codex.enemies[id] || 0;
        const traits = [];
        if (def.static) traits.push('固定不动');
        if (def.unlockWave) traits.push(`第 ${def.unlockWave} 波解锁`);
        if (def.reviveCount) traits.push('复活一次');
        if (def.armor) traits.push('护甲减伤');
        if (def.summonInterval) traits.push('召唤小怪');
        if (def.bubbleInterval) traits.push('吐泡泡挡弹');
        if (def.pulseInterval) traits.push('加速友军');
        if (def.homing || def.bounces) traits.push('弹射/抛射');
        if (id === 'clown') traits.push('周期虚化 + 死亡爆炸');
        if (id === 'spiky') traits.push('蜷缩反弹普通弹');
        if (id === 'blinker') traits.push('瞬移到主角身边');
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:#FF8FA8">
          <span class="mod-toybox-codex-icon">${iconSvg('bug')}</span>
          <div><b>${def.name}</b>
          <p>生命 ${def.hp} · 接触伤害 ${def.contactDamage || 0}${traits.length ? ` · ${traits.join(' / ')}` : ''}</p>
          <small>${count ? `已遭遇 ${count} 次` : '未遭遇'}</small></div>
        </div>`);
      }
    } else {
      for (const variant of BOSS_VARIANTS) {
        const count = codex.bosses[variant.id] || 0;
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:#B07CE8">
          <span class="mod-toybox-codex-icon">${iconSvg('crown')}</span>
          <div><b>${variant.name}</b>
          <p>改造原型：${variant.base} · 特性：${variant.trait || '改造首领'} · 每 10 波登场</p>
          <small>${count ? `已击败/遭遇 ${count} 次` : '未遭遇'}</small></div>
        </div>`);
      }
      for (const af of Object.values(BOSS_AFFIX_MAP)) {
        const count = codex.affixes[af.id] || 0;
        items.push(`<div class="mod-toybox-codex-item${count ? '' : ' is-locked'}" style="--family-color:#FFD15C">
          <span class="mod-toybox-codex-icon">${iconSvg('star')}</span>
          <div><b>词缀·${af.name}</b>
          <p>${af.desc || 'Boss 随机词缀（第 20 波起出现）'}</p>
          <small>${count ? `已遭遇 ${count} 次` : '未遭遇'}</small></div>
        </div>`);
      }
    }
    el.codexBody.innerHTML = items.join('');
  }

  function openCodex(tab = codexTab) {
    codexTab = tab || 'cards';
    if (el.codexModal) el.codexModal.hidden = false;
    renderCodex();
    audio.sfx('card_hover', { throttle: 80 });
  }

  function closeCodex() {
    if (el.codexModal) el.codexModal.hidden = true;
  }

  function bindEvents() {
    const opts = { signal };
    window.addEventListener('keydown', (ev) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code) && g && g.phase === 'playing') ev.preventDefault();
      if (ev.code === 'KeyR' && g && g.phase === 'playing') { startReload(); return; }
      if (ev.code === 'Escape') {
        if (el.codexModal && !el.codexModal.hidden) { closeCodex(); return; }
        if (g && (g.phase === 'playing' || g.phase === 'portal')) pauseGame(false);
        else if (g && g.phase === 'paused') resumeGame();
        return;
      }
      keys.add(ev.code);
    }, opts);
    window.addEventListener('keyup', (ev) => { keys.delete(ev.code); }, opts);
    window.addEventListener('blur', () => {
      keys.clear();
      pointerState.mouseDown = false;
      if (g && (g.phase === 'playing' || g.phase === 'portal')) pauseGame(true);
    }, opts);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && g && (g.phase === 'playing' || g.phase === 'portal')) pauseGame(true);
    }, opts);

    // Canvas mouse input
    const toWorld = (ev) => {
      const rect = el.canvas.getBoundingClientRect();
      const cam = (g && g.camera) || { x: 0, y: 0, w: WORLD_W, h: activeWorldH };
      return {
        x: cam.x + ((ev.clientX - rect.left) / Math.max(1, rect.width)) * cam.w,
        y: cam.y + ((ev.clientY - rect.top) / Math.max(1, rect.height)) * cam.h
      };
    };
    el.canvas.addEventListener('pointermove', (ev) => {
      const pt = toWorld(ev);
      pointerState.mouseWorldX = pt.x; pointerState.mouseWorldY = pt.y; pointerState.mouseInside = true;
      if (g) { g.mouse.x = pt.x; g.mouse.y = pt.y; g.mouse.active = true; }
    }, opts);
    el.canvas.addEventListener('pointerdown', (ev) => {
      if (g && g.inputMode === 'touch') return;
      ev.preventDefault();
      const pt = toWorld(ev);
      pointerState.mouseWorldX = pt.x; pointerState.mouseWorldY = pt.y; pointerState.mouseInside = true;
      if (!g) return;
      g.mouse.x = pt.x; g.mouse.y = pt.y; g.mouse.active = true;
      // 右键释放大招（能量满且不在冷却时）
      if (ev.button === 2) {
        castUlt();
        return;
      }
      if (ev.button === 0) {
        pointerState.mouseDown = true;
        if (g.phase === 'playing' || g.phase === 'portal') audio.unlock();
      }
    }, opts);
    window.addEventListener('pointerup', (ev) => {
      if (ev.button === 0 || ev.pointerType === 'mouse') pointerState.mouseDown = false;
      if (g) g.cardNeedsRelease = false;
    }, opts);
    window.addEventListener('pointercancel', () => { if (g) g.cardNeedsRelease = false; }, opts);
    el.canvas.addEventListener('pointerleave', () => { if (g) g.mouse.active = false; }, opts);
    el.canvas.addEventListener('contextmenu', (ev) => ev.preventDefault(), opts);

    // v8 动态半透明摇杆：下半屏任意位置按下即在触点出现，松手回中，约 1.5s 无操作自动淡出
    {
      const stick = el.sticks.move;
      const layer = el.mtouch;
      const clearStickTimer = () => {
        if (stickHideTimer) { clearTimeout(stickHideTimer); stickHideTimer = 0; }
      };
      const showStickAt = (clientX, clientY) => {
        if (!stick.el || !layer) return;
        const layerRect = layer.getBoundingClientRect();
        const localX = clientX - layerRect.left;
        const localY = clientY - layerRect.top;
        stick.el.style.left = `${Math.round(localX)}px`;
        stick.el.style.top = `${Math.round(localY)}px`;
        stick.el.classList.add('is-visible');
        stick.el.classList.remove('is-release');
        stick.startX = clientX; stick.startY = clientY;
        const rect = stick.el.getBoundingClientRect();
        stick.max = Math.max(22, (rect.width || 84) * 0.38);
      };
      const updateStick = (clientX, clientY) => {
        const max = stick.max || 32;
        let dx = (clientX - stick.startX) / max;
        let dy = (clientY - stick.startY) / max;
        const mag = Math.hypot(dx, dy);
        if (mag > 1) { dx /= mag; dy /= mag; }
        stick.dx = dx; stick.dy = dy; stick.mag = Math.min(1, mag);
        if (stick.knob) stick.knob.style.transform = `translate(${Math.round(dx * max * 0.72)}px, ${Math.round(dy * max * 0.72)}px)`;
      };
      const endStick = (ev) => {
        if (!stick.active) return;
        if (ev && ev.pointerId !== undefined && stick.pointerId !== null && ev.pointerId !== stick.pointerId) return;
        stick.active = false; stick.pointerId = null; stick.dx = 0; stick.dy = 0; stick.mag = 0;
        if (stick.knob) stick.knob.style.transform = 'translate(0px, 0px)';
        if (stick.el) {
          stick.el.classList.remove('is-active');
          stick.el.classList.add('is-release');
        }
        if (g) g.cardNeedsRelease = false;
        clearStickTimer();
        stickHideTimer = window.setTimeout(() => {
          stickHideTimer = 0;
          if (!stick.active && stick.el) stick.el.classList.remove('is-visible', 'is-release');
        }, 1500);
      };
      if (layer && stick.el) {
        layer.addEventListener('pointerdown', (ev) => {
          if (!g || (g.phase !== 'playing' && g.phase !== 'portal')) return;
          const rect = layer.getBoundingClientRect();
          // 上半屏不触发移动摇杆（暂停/大招条位于上层独立按钮，不经过本层）
          if (ev.clientY - rect.top < rect.height * 0.5) return;
          ev.preventDefault();
          if (stick.active) return;
          clearStickTimer();
          stick.active = true; stick.pointerId = ev.pointerId;
          showStickAt(ev.clientX, ev.clientY);
          stick.el.classList.add('is-active');
          stick.el.classList.remove('is-release');
          try { layer.setPointerCapture(ev.pointerId); } catch (error) { /* optional */ }
          updateStick(ev.clientX, ev.clientY);
          if (g.phase === 'playing') audio.unlock();
        }, opts);
        layer.addEventListener('pointermove', (ev) => {
          if (!stick.active || ev.pointerId !== stick.pointerId) return;
          ev.preventDefault();
          updateStick(ev.clientX, ev.clientY);
        }, opts);
        layer.addEventListener('pointerup', endStick, opts);
        layer.addEventListener('pointercancel', endStick, opts);
        layer.addEventListener('lostpointercapture', endStick, opts);
      }
    }

    el.startBtn.addEventListener('click', () => {
      if (!g || g.phase !== 'ready') return;
      startExpandFlow();
    }, opts);
    for (const tab of el.pauseTabs) {
      tab.addEventListener('click', () => {
        if (!g || g.phase !== 'paused') return;
        setPauseTab(tab.dataset.pauseTab || 'build');
        audio.sfx('card_hover', { throttle: 80 });
      }, opts);
    }
    if (el.restartBtn) el.restartBtn.addEventListener('click', () => {
      if (!g || g.phase !== 'paused') return;
      if (!restartArmed) {
        disarmPauseMinor();
        restartArmed = true;
        el.restartBtn.classList.add('is-armed');
        el.restartBtn.dataset.armed = '1';
        el.restartBtn.textContent = '再点一次确认重开';
        restartArmTimer = window.setTimeout(() => {
          restartArmTimer = 0;
          if (restartArmed) disarmPauseMinor();
        }, 2600);
        return;
      }
      if (restartArmTimer) { clearTimeout(restartArmTimer); restartArmTimer = 0; }
      restartCurrentRun();
    }, opts);
    if (el.quitBtn) {
      el.quitBtn.removeEventListener('click', quitToReady, opts);
      el.quitBtn.addEventListener('click', () => {
        if (!g || g.phase !== 'paused') return;
        if (!quitArmed) {
          disarmPauseMinor();
          quitArmed = true;
          el.quitBtn.classList.add('is-armed');
          el.quitBtn.dataset.armed = '1';
          el.quitBtn.textContent = '再点一次确认退出';
          quitArmTimer = window.setTimeout(() => {
            quitArmTimer = 0;
            if (quitArmed) disarmPauseMinor();
          }, 2600);
          return;
        }
        if (quitArmTimer) { clearTimeout(quitArmTimer); quitArmTimer = 0; }
        quitToReady();
      }, opts);
    }
    el.weaponCards.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-weapon-id]');
      if (!btn) return;
      startRunWithWeapon(btn.dataset.weaponId);
    }, opts);
    el.cardList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-card-idx]');
      if (!btn) return;
      pickCard(Number(btn.dataset.cardIdx));
    }, opts);
    el.cardList.addEventListener('pointerover', (ev) => {
      if (ev.target.closest('[data-card-idx]')) audio.sfx('card_hover', { throttle: 60 });
    }, opts);
    if (el.cardReroll) el.cardReroll.addEventListener('click', () => {
      if (!g || g.phase !== 'card' || g.freeRerollUsed) return;
      g.freeRerollUsed = true;
      audio.sfx('card_hover', { throttle: 80 });
      openCardModal('supply', { reroll: true });
    }, opts);
    el.specialList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-special-idx]');
      if (!btn) return;
      pickSpecial(Number(btn.dataset.specialIdx));
    }, opts);
    if (el.specialSkip) el.specialSkip.addEventListener('click', pickSpecialSkip, opts);
    el.specialList.addEventListener('pointerover', (ev) => {
      if (ev.target.closest('[data-special-idx]')) audio.sfx('card_hover', { throttle: 60 });
    }, opts);
    el.resumeBtn.addEventListener('click', resumeGame, opts);
    el.pauseBtn.addEventListener('click', () => pauseGame(false), opts);
    el.pauseBtnTouch.addEventListener('click', () => pauseGame(false), opts);
    el.ultBtn.addEventListener('click', () => {
      if (g && (g.phase === 'playing' || g.phase === 'portal')) { audio.unlock(); castUlt(); }
    }, opts);
    el.readyUltPick.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-ult-pick]');
      if (!btn || !ULTS[btn.dataset.ultPick]) return;
      selectedUltId = btn.dataset.ultPick;
      if (g) g.ultId = selectedUltId;
      audio.sfx('card_hover', { throttle: 80 });
      updateHud();
    }, opts);
    if (el.readyContractPick) el.readyContractPick.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-contract-pick]');
      if (!btn || !CONTRACTS[btn.dataset.contractPick]) return;
      selectedContractId = btn.dataset.contractPick;
      records.contract = selectedContractId;
      saveRecords(records);
      if (g) {
        g.contractId = selectedContractId;
        if (g.phase === 'ready') {
          g.player.stats = computeStats({}, g.player.weaponId);
          applyContractToStats(g.player.stats);
        }
      }
      audio.sfx('card_hover', { throttle: 80 });
      updateHud();
    }, opts);
    el.openCodexBtn.addEventListener('click', () => openCodex('cards'), opts);
    el.pauseCodexBtn.addEventListener('click', () => openCodex('cards'), opts);
    el.codexClose.addEventListener('click', closeCodex, opts);
    el.codexReset.addEventListener('click', () => {
      if (!window.confirm('确定重置图鉴收集进度吗？最高分记录不会受影响。')) return;
      codex = defaultCodex();
      saveCodex(codex);
      renderCodex();
      audio.sfx('deny', { throttle: 100 });
    }, opts);
    for (const tab of el.codexTabs) {
      tab.addEventListener('click', () => { codexTab = tab.dataset.codexTab || 'cards'; renderCodex(); }, opts);
    }
    el.retryBtn.addEventListener('click', () => {
      el.resultModal.hidden = true;
      ensureExpandedLayout();
      resetRun(g ? g.player.weaponId : 'peashooter');
      g.phase = 'weapon';
      applyStageScale();
      openWeaponModal();
      updateHud();
      renderer.draw(g);
    }, opts);
    el.resultQuitBtn.addEventListener('click', quitToReady, opts);

    const toggleMusic = () => {
      records.music = !records.music; saveRecords(records);
      audio.setSettings({ music: records.music });
      if (records.music && g && g.phase === 'playing') { audio.unlock(); audio.setActive(true); }
      updateHud();
    };
    const toggleSfx = () => {
      records.sfx = !records.sfx; saveRecords(records);
      audio.setSettings({ sfx: records.sfx });
      updateHud();
    };
    const toggleShake = () => {
      const order = [1, 0.5, 0];
      records.shakeLevel = order[(order.indexOf(records.shakeLevel) + 1) % order.length];
      saveRecords(records);
      if (g) { g.shakeLevel = records.shakeLevel; g.shakeEnabled = records.shakeLevel > 0; }
      updateHud();
    };
    const toggleLowHp = () => {
      records.lowHpGlow = !records.lowHpGlow; saveRecords(records);
      updateHud();
    };
    el.toggleMusic.addEventListener('click', toggleMusic, opts);
    el.toggleSfx.addEventListener('click', toggleSfx, opts);
    el.settingMusic.addEventListener('click', toggleMusic, opts);
    el.settingSfx.addEventListener('click', toggleSfx, opts);
    el.settingShake.addEventListener('click', toggleShake, opts);
    if (el.settingLowHp) el.settingLowHp.addEventListener('click', toggleLowHp, opts);
    const applyControlStyle = () => {
      rootEl.style.setProperty('--tb-stick-scale', String(records.stickScale));
      rootEl.style.setProperty('--tb-control-opacity', String(records.controlOpacity));
    };
    applyControlStyle();
    const bindRange = (node, key, onInput) => {
      if (!node) return;
      node.addEventListener('input', () => {
        records[key] = clamp(Number(node.value) / 100, 0, 1.3);
        saveRecords(records);
        if (onInput) onInput();
        updateHud();
      }, opts);
    };
    bindRange(el.settingMusicVol, 'musicVol', () => audio.setSettings({ musicVol: records.musicVol }));
    bindRange(el.settingSfxVol, 'sfxVol', () => audio.setSettings({ sfxVol: records.sfxVol }));
    bindRange(el.settingStickScale, 'stickScale', applyControlStyle);
    bindRange(el.settingOpacity, 'controlOpacity', applyControlStyle);
    if (el.settingAutoFire) el.settingAutoFire.addEventListener('click', () => {
      // v7：触屏自动锁敌为固定行为，不再允许关闭，避免手机端停火失效
      updateHud();
    }, opts);
    if (el.settingAimAssist) el.settingAimAssist.addEventListener('click', () => {
      records.aimAssist = !records.aimAssist; saveRecords(records); updateHud();
    }, opts);
    if (el.settingDamage) el.settingDamage.addEventListener('click', () => {
      const order = ['full', 'simple', 'off'];
      records.damageDisplay = order[(order.indexOf(records.damageDisplay) + 1) % order.length];
      saveRecords(records);
      if (g) g.damageDisplayMode = records.damageDisplay;
      updateHud();
    }, opts);

    window.addEventListener('resize', onViewportChange, opts);
    window.addEventListener('orientationchange', onViewportChange, opts);
    window.addEventListener('wheel', guardPageScroll, { signal, passive: false });
    window.addEventListener('touchmove', guardPageScroll, { signal, passive: false });
    window.addEventListener('scroll', guardScrollPosition, { signal, passive: true });
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener('resize', onViewportChange, opts);
    }
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        if (!g || expanding) return;
        applyStageScale();
      });
      resizeObserver.observe(rootEl);
    }
    if (reducedQuery && reducedQuery.addEventListener) {
      reducedQuery.addEventListener('change', onReducedChange, { signal });
    }
  }

  function onReducedChange(ev) {
    reducedMotion = Boolean(ev.matches);
    if (g) g.reducedMotion = reducedMotion;
  }

  function pageChrome() {
    return {
      header: document.querySelector('.site-header'),
      switchBar: document.querySelector('[data-game-switch-bar]') || document.querySelector('.detail-game-switch')
    };
  }

  function measurePinHeight() {
    const chrome = pageChrome();
    if (!chrome.header || !chrome.switchBar) return 0;
    const headerH = chrome.header.getBoundingClientRect().height;
    const switchH = chrome.switchBar.getBoundingClientRect().height;
    return Math.max(0, Math.round(headerH + switchH));
  }

  function computeStageMetrics(isExpanded, touch, landscape) {
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const pinH = measurePinHeight();
    if (touch) {
      const availW = Math.max(260, viewW - 8);
      const availH = Math.max(220, viewH - pinH);
      const stageBorder = 4; // 2px 边框 × 2（border-box）
      // 横屏超宽时把舞台限制在世界宽度整数 2× 内并居中，避免超出世界边界或非整数拉伸
      const outerW = Math.min(availW, WORLD_W * 2 + stageBorder);
      const outerH = isExpanded ? availH : 0;
      const innerW = Math.max(120, outerW - stageBorder);
      const innerH = Math.max(120, (isExpanded ? availH : availH) - stageBorder);
      const view = { id: 'tall', w: innerW / 2, h: innerH / 2, scale: 2 };
      return { touch: true, landscape, view, outerW, outerH, scale: 2, pinH };
    }
    const maxW = Math.max(320, Math.min(el.shell.clientWidth || rootEl.clientWidth || 1120, 1180));
    const availH = Math.max(200, viewH - pinH);
    const stageBorder = 6; // 桌面 3px 边框 × 2（border-box）
    let k = Math.floor(Math.min((maxW - stageBorder) / WORLD_W, (availH - stageBorder) / WORLD_H));
    k = Math.max(1, Math.min(3, k));
    const view = { ...DESKTOP_VIEW, scale: k };
    return {
      touch: false, landscape: false, view,
      outerW: WORLD_W * k + stageBorder,
      outerH: isExpanded ? WORLD_H * k + stageBorder : 0,
      scale: k, pinH
    };
  }

  function applyExpandedChromeVar(pinH, expandedNow) {
    if (expandedNow && pinH > 0) rootEl.style.setProperty('--tbx-pin-bottom', `${pinH}px`);
    else rootEl.style.removeProperty('--tbx-pin-bottom');
  }

  function instantScrollTo(y) {
    try {
      window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    } catch (error) {
      const html = document.documentElement;
      const prev = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      window.scrollTo(0, y);
      html.style.scrollBehavior = prev;
    }
  }

  function scrollToPin(behavior = 'auto') {
    if (!g || rootEl.dataset.expanded !== '1') return;
    const chrome = pageChrome();
    if (!chrome.header || !chrome.switchBar) return;
    const headerH = Math.round(chrome.header.getBoundingClientRect().height);
    const swTopDoc = chrome.switchBar.getBoundingClientRect().top + window.scrollY;
    const target = Math.max(0, Math.round(swTopDoc - headerH));
    pinnedScrollY = target;
    if (Math.abs(window.scrollY - target) < 1) return;
    if (behavior === 'smooth' && !reducedMotion) {
      try { window.scrollTo({ top: target, left: 0, behavior: 'smooth' }); } catch (error) { instantScrollTo(target); }
    } else {
      instantScrollTo(target);
    }
  }

  function applyStageScale() {
    if (!g) return;
    const touch = detectTouch();
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const landscape = touch && viewW > viewH && viewH <= 560;
    rootEl.dataset.touch = touch ? '1' : '0';
    rootEl.dataset.orientation = landscape ? 'landscape' : 'portrait';
    const isExpanded = rootEl.dataset.expanded === '1';
    const metrics = computeStageMetrics(isExpanded, touch, landscape);
    const view = metrics.view;
    stageScale = metrics.scale;
    currentView = view;
    rootEl.dataset.view = view.id;
    applyExpandedChromeVar(metrics.pinH, isExpanded);
    el.stage.style.width = `${metrics.outerW}px`;
    if (isExpanded) {
      el.stage.style.height = `${metrics.outerH}px`;
    } else {
      el.stage.style.height = 'auto';
    }
    setCameraView(view, false);
    if (g && renderer) renderer.draw(g);
  }

  function saveReadyScrollIfNeeded() {
    if (didSaveReadyScroll || rootEl.dataset.expanded === '1') return;
    savedReadyScrollY = window.scrollY;
    didSaveReadyScroll = true;
  }

  function restoreReadyScroll() {
    if (!didSaveReadyScroll) return;
    const y = savedReadyScrollY;
    didSaveReadyScroll = false;
    const apply = () => {
      if (disposed || !g || g.phase !== 'ready' || rootEl.dataset.expanded === '1') return;
      instantScrollTo(y);
    };
    apply();
    if (pinTimer) clearTimeout(pinTimer);
    pinTimer = window.setTimeout(() => {
      pinTimer = 0;
      apply();
    }, 80);
  }

  function lockExpandedScroll() {
    scrollToPin('auto');
    pinnedScrollY = Math.round(window.scrollY);
    rootEl.dataset.locked = '1';
  }

  function guardPageScroll(ev) {
    if (!g || rootEl.dataset.expanded !== '1' || rootEl.dataset.locked !== '1') return;
    if (expanding) return;
    const target = ev.target instanceof Element ? ev.target : null;
    const modal = target ? target.closest('.mod-toybox-modal') : null;
    if (modal && modal.contains(target) && !modal.hidden) {
      // 弹层内部滚动区域自行处理；阻止冒泡到页面回弹由 overscroll-behavior 与 scroll 兜底
      return;
    }
    if (ev.type === 'touchmove' || ev.type === 'wheel') {
      if (ev.cancelable) ev.preventDefault();
    }
  }

  function guardScrollPosition() {
    if (!g || rootEl.dataset.expanded !== '1' || rootEl.dataset.locked !== '1' || expanding) return;
    if (Math.abs(window.scrollY - pinnedScrollY) > 1) instantScrollTo(pinnedScrollY);
  }

  function leaveExpandedLayout() {
    if (expandRaf) { cancelAnimationFrame(expandRaf); expandRaf = 0; }
    if (expandTimer) { clearTimeout(expandTimer); expandTimer = 0; }
    if (expandEndTimer) { clearTimeout(expandEndTimer); expandEndTimer = 0; }
    if (pinTimer) { clearTimeout(pinTimer); pinTimer = 0; }
    expandRaf = 0; expandTimer = 0; expandEndTimer = 0; pinTimer = 0;
    expanding = false;
    expanded = false;
    pinnedScrollY = 0;
    rootEl.dataset.expanded = '0';
    delete rootEl.dataset.locked;
    delete rootEl.dataset.expanding;
    el.stage.classList.remove('is-expanding');
    el.stage.style.transition = '';
    rootEl.classList.remove('is-expanded');
    if (el.startBtn) {
      el.startBtn.disabled = false;
      el.startBtn.removeAttribute('aria-busy');
    }
    applyExpandedChromeVar(0, false);
    if (resizeObserver) {
      try { resizeObserver.observe(rootEl); } catch (error) { /* noop */ }
    }
  }

  function ensureExpandedLayout(immediate = true) {
    if (rootEl.dataset.expanded === '1' && !expanding) {
      if (rootEl.dataset.locked !== '1') {
        applyStageScale();
        scrollToPin('auto');
        lockExpandedScroll();
      }
      return;
    }
    if (expanding) {
      if (expandRaf) { cancelAnimationFrame(expandRaf); expandRaf = 0; }
      if (expandTimer) { clearTimeout(expandTimer); expandTimer = 0; }
      if (expandEndTimer) { clearTimeout(expandEndTimer); expandEndTimer = 0; }
      expanding = false;
      delete rootEl.dataset.expanding;
      el.stage.classList.remove('is-expanding');
      el.stage.style.transition = '';
    }
    expanded = true;
    rootEl.dataset.expanded = '1';
    rootEl.classList.add('is-expanded');
    applyStageScale();
    if (immediate) {
      scrollToPin('auto');
      lockExpandedScroll();
    }
  }

  function finishStartExpand() {
    if (!expanding || disposed) return;
    if (expandEndTimer) { clearTimeout(expandEndTimer); expandEndTimer = 0; }
    if (expandTimer) { clearTimeout(expandTimer); expandTimer = 0; }
    expanding = false;
    delete rootEl.dataset.expanding;
    el.stage.classList.remove('is-expanding');
    el.stage.style.transition = '';
    if (el.startBtn) {
      el.startBtn.disabled = false;
      el.startBtn.removeAttribute('aria-busy');
    }
    applyStageScale();
    scrollToPin('auto');
    lockExpandedScroll();
    if (!g || g.phase !== 'ready') return;
    audio.setBgm('menu');
    g.phase = 'weapon';
    el.ready.hidden = true;
    openWeaponModal();
    updateHud();
    renderer.draw(g);
    if (pinTimer) clearTimeout(pinTimer);
    pinTimer = window.setTimeout(() => {
      pinTimer = 0;
      if (!rootEl.dataset.expanded || rootEl.dataset.expanded !== '1' || !g || g.phase === 'ready') return;
      applyStageScale();
      scrollToPin('auto');
    }, 90);
  }

  function startExpandFlow() {
    if (!g || g.phase !== 'ready' || expanding) return;
    saveReadyScrollIfNeeded();
    audio.unlock();
    audio.setBgm('menu');
    audio.sfx('card_pick');
    if (el.startBtn) {
      el.startBtn.disabled = true;
      el.startBtn.setAttribute('aria-busy', 'true');
    }
    expanded = true;
    expanding = true;
    rootEl.dataset.expanded = '1';
    rootEl.dataset.expanding = '1';
    rootEl.classList.add('is-expanded');
    const fromRect = el.stage.getBoundingClientRect();
    const fromW = Math.max(200, Math.round(fromRect.width));
    const fromH = Math.max(160, Math.round(fromRect.height));
    const metrics = computeStageMetrics(true, detectTouch(), rootEl.dataset.orientation === 'landscape');
    applyExpandedChromeVar(metrics.pinH, true);
    if (reducedMotion) {
      applyStageScale();
      scrollToPin('auto');
      lockExpandedScroll();
      finishStartExpand();
      return;
    }
    scrollToPin('smooth');
    el.stage.style.transition = 'none';
    el.stage.style.width = `${fromW}px`;
    el.stage.style.height = `${fromH}px`;
    void el.stage.offsetHeight;
    el.stage.classList.add('is-expanding');
    el.stage.style.transition = '';
    const startExpandAnim = () => {
      expandRaf = 0;
      if (!expanding || disposed) return;
      el.stage.style.width = `${metrics.outerW}px`;
      el.stage.style.height = `${metrics.outerH}px`;
    };
    expandRaf = requestAnimationFrame(startExpandAnim);
    const onEnd = (ev) => {
      if (ev && ev.target !== el.stage) return;
      if (ev && ev.propertyName && ev.propertyName !== 'height' && ev.propertyName !== 'width') return;
      el.stage.removeEventListener('transitionend', onEnd);
      finishStartExpand();
    };
    el.stage.addEventListener('transitionend', onEnd, { signal });
    expandTimer = window.setTimeout(() => {
      expandTimer = 0;
      el.stage.removeEventListener('transitionend', onEnd);
      finishStartExpand();
    }, 620);
  }

  function onViewportChange() {
    if (!g) return;
    if (expanding) return;
    applyStageScale();
    if (rootEl.dataset.expanded === '1') {
      if (pinTimer) clearTimeout(pinTimer);
      pinTimer = window.setTimeout(() => {
        pinTimer = 0;
        if (!g || disposed || rootEl.dataset.expanded !== '1') return;
        applyStageScale();
        scrollToPin('auto');
      }, 60);
    }
  }

  /* ---------------------------- Main loop -------------------------------- */

  function cancelLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  function frame(ts) {
    rafId = 0;
    if (disposed || !g || (g.phase !== 'playing' && g.phase !== 'portal')) return;
    if (document.hidden) { pauseGame(true); return; }
    const rawMs = lastTs > 0 ? Math.max(0, ts - lastTs) : 16.7;
    const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000 || 0));
    if (rawMs > 0 && rawMs < 120) {
      perfEma = perfEma * 0.9 + rawMs * 0.1;
      if (perfEma > 26) {
        perfSlowFrames += 1; perfFastFrames = 0;
        if (perfSlowFrames >= 90 && !g.lowFx) {
          g.lowFx = true; rootEl.dataset.lowfx = '1'; perfSlowFrames = 0;
        }
      } else if (perfEma < 18) {
        perfFastFrames += 1; perfSlowFrames = 0;
        if (perfFastFrames >= 240 && g.lowFx) {
          g.lowFx = false; delete rootEl.dataset.lowfx; perfFastFrames = 0;
        }
      } else {
        perfSlowFrames = 0; perfFastFrames = 0;
      }
    }
    lastTs = ts;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 4 && (g.phase === 'playing' || g.phase === 'portal')) {
      step(STEP);
      acc -= STEP;
      steps += 1;
    }
    if (acc > 0.25) acc = 0;
    if (g.phase === 'playing' || g.phase === 'portal' || g.phase === 'paused') renderer.draw(g);
    updateHud();
    if ((g.phase === 'playing' || g.phase === 'portal') && !rafId) rafId = requestAnimationFrame(frame);
  }

  function ensureLoop() {
    if (disposed || !g || (g.phase !== 'playing' && g.phase !== 'portal')) return;
    if (rafId) return;
    lastTs = performance.now();
    acc = 0;
    rafId = requestAnimationFrame(frame);
  }

  function startRunWithWeapon(weaponId) {
    const wid = WEAPONS[weaponId] ? weaponId : 'peashooter';
    ensureExpandedLayout();
    resetRun(wid);
    recordCodex('weapons', wid);
    g.phase = 'playing';
    el.weaponModal.hidden = true;
    el.ready.hidden = true;
    applyStageScale();
    audio.unlock();
    audio.setBgm('normal');
    audio.sfx('card_pick');
    startWave(1);
    ensureLoop();
    updateHud();
  }

  /* ---------------------------- Snapshot / test hooks -------------------- */

  function activeList(pool) { return pool.filter((x) => x.active); }

  function snapshot() {
    if (!g) return null;
    const p = g.player;
    return {
      phase: g.phase,
      paused: g.phase === 'paused',
      pauseReason: g.pauseReason || null,
      touch: detectTouch(),
      orientation: rootEl.dataset.orientation || 'portrait',
      controlsVisible: rootEl.dataset.touch === '1',
      kills: g.stats.kills,
      hits: g.stats.hits,
      shots: g.stats.shots,
      crits: g.stats.crits,
      score: g.stats.score,
      pickupsCollected: g.stats.pickups,
      pickupCount: activeList(g.pickups).length,
      hasRaf: Boolean(rafId),
      time: Number(g.time.toFixed(3)),
      wave: g.wave,
      waveKind: g.waveKind,
      wavePlanKind: g.wavePlan ? g.wavePlan.kind : null,
      waveTotal: g.wavePlan ? g.wavePlan.spawns.length : 0,
      waveSpawnIndex: g.waveSpawnIndex,
      waves: 'infinite',
      luck: g.luck,
      luckTotal: g.luck + (p.stats.luckBonus || 0),
      chargeNeed: p.chargeNeed,
      recoveryCount: p.recoveryCount || 0,
      contractId: g.contractId || 'none',
      chaosRule: g.chaosRule ? g.chaosRule.id : null,
      freeRerollUsed: Boolean(g.freeRerollUsed),
      supplyOffers: g.supplyOffers || 0,
      combo: g.combo || 0,
      comboMax: g.comboMax || 0,
      noHitWave: Boolean(g.noHitWave),
      cardLocked: Boolean(g.cardNeedsRelease || performance.now() < (g.cardLockUntil || 0)),
      gumZoneCount: (g.gumZones || []).length,
      portal: g.portal ? { x: g.portal.x, y: g.portal.y, radius: g.portal.radius, active: g.portal.active, age: Number(g.portal.age.toFixed(2)) } : null,
      vacuum: g.vacuum,
      arenaId: g.arenaId,
      arenaName: g.arena.name,
      arena: { id: g.arena.id, name: g.arena.name, obstacles: g.arena.obstacles, terrains: g.arena.terrains },
      obstacles: g.arena.obstacles,
      terrains: g.arena.terrains,
      player: {
        x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)),
        hp: p.hp, maxHp: p.maxHp, ammo: p.ammo, magazine: p.magazine,
        charge: Number(p.charge.toFixed(2)), chargeNeed: p.chargeNeed, reloadTimer: Number(p.reloadTimer.toFixed(3)),
        weaponId: p.weaponId, weaponName: p.stats.weaponName,
        specials: (p.specials || []).slice(), damageTakenMult: p.stats.damageTakenMult, ghost: Boolean(p.stats.ghost),
        autoShield: Boolean(p.stats.autoShield), autoShieldTimer: Number((p.autoShieldTimer || 0).toFixed(2)),
        pellets: p.stats.pellets || 1, critBurst: p.stats.critBurst || 0, healOnKill: p.stats.healOnKill || 0,
        shieldTimer: Number(p.shieldTimer.toFixed(2)), speedBoostTimer: Number(p.speedBoostTimer.toFixed(2)),
        invuln: Number(p.invuln.toFixed(2)), aimAngle: Number(p.aimAngle.toFixed(3)),
        hpBarTimer: Number((p.hpBarTimer || 0).toFixed(2)), hpBarFlash: Number((p.hpBarFlash || 0).toFixed(2)), hpBarHeal: Number((p.hpBarHeal || 0).toFixed(2)),
        hpBarSegments: Math.max(6, Math.min(20, Math.ceil(Math.max(1, p.maxHp || 1) / 16))),
        moving: p.moving, damage: p.stats.damage, fireInterval: p.stats.fireInterval,
        weakMult: p.stats.weakMult, moveSpeed: p.stats.moveSpeed,
        bulletCount: p.stats.bulletCount, rowCount: p.stats.rowCount,
        pierce: p.stats.pierce, bounce: p.stats.bounce,
        poisonLevel: p.stats.poisonLevel || 0, thunderLevel: p.stats.thunderLevel || 0, iceLevel: p.stats.iceLevel || 0, fireLevel: p.stats.fireLevel || 0,
        elementPower: p.stats.elementPower || 1, gumBurstRatio: p.stats.gumBurstRatio || 0,
        elementHarmony: p.stats.elementHarmony || 0, fireKindling: Boolean(p.stats.fireKindling),
        burstQueueLength: (p.burstQueue || []).length
      },
      ult: {
        id: g.ultId, name: (ULTS[g.ultId] || ULTS['sugar-overload']).name,
        energy: Number((g.ultEnergy || 0).toFixed(2)),
        cooldown: Number((g.ultCooldown || 0).toFixed(2)),
        freeze: Number((g.ultFreeze || 0).toFixed(2)),
        buff: Number((g.ultBuffTimer || 0).toFixed(2)),
        weak: Number((g.ultWeakTimer || 0).toFixed(2)),
        ready: g.ultCooldown <= 0 && g.ultEnergy >= (ULTS[g.ultId] || ULTS['sugar-overload']).energyMax,
        used: g.stats.ultsUsed || 0,
        whale: Boolean(g.ultWhale && g.ultWhale.active)
      },
      bonds: bondStates(p.upgrades),
      blasts: (g.blasts || []).map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), timer: Number(b.timer.toFixed(2)), radius: b.radius })),
      zaps: (g.zaps || []).map((z) => ({ x1: Math.round(z.x1), y1: Math.round(z.y1), x2: Math.round(z.x2), y2: Math.round(z.y2), life: Number(z.life.toFixed(2)), brittle: Boolean(z.brittle) })),
      fireBombs: (g.fireBombs || []).map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), timer: Number(b.timer.toFixed(2)), radius: b.radius, damage: Math.round(b.damage) })),
      reactions: (g.reactions || []).map((r) => ({ type: r.type, x: Math.round(r.x), y: Math.round(r.y), life: Number(r.life.toFixed(2)) })),
      codex: {
        cards: { ...codex.cards }, weapons: { ...codex.weapons }, ults: { ...codex.ults }, bonds: { ...codex.bonds }, specials: { ...codex.specials },
        enemies: { ...(codex.enemies || {}) }, bosses: { ...(codex.bosses || {}) }, affixes: { ...(codex.affixes || {}) },
        elements: { ...(codex.elements || {}) }
      },
      enemies: g.enemies.filter((e) => !e.dead).map((e) => ({
        id: e.id, type: e.type, x: Number(e.x.toFixed(2)), y: Number(e.y.toFixed(2)),
        hp: Math.round(e.hp), maxHp: e.maxHp, state: e.state, elite: e.elite,
        radius: e.radius, bossPhase: e.bossPhase || 0, bossState: e.bossState || '',
        bossVariant: e.bossVariant || '', bossName: e.bossName || '', shieldTimer: Number((e.shieldTimer || 0).toFixed(2)),
        beamAngle: e.beamAngle || 0, revived: Boolean(e.revived),
        slowTimer: Number((e.slowTimer || 0).toFixed(2)), slowMult: Number((e.slowMult || 1).toFixed(2)),
        poisonTime: Number((e.poisonTime || 0).toFixed(2)), poisonDps: Number((e.poisonDps || 0).toFixed(2)),
        freezeTimer: Number((e.freezeTimer || 0).toFixed(2)), iceStacks: e.iceStacks || 0, fireMarks: e.fireMarks || 0,
        poisonCd: Number((e.poisonCd || 0).toFixed(2)), thunderCd: Number((e.thunderCd || 0).toFixed(2)),
        iceHitCd: Number((e.iceHitCd || 0).toFixed(2)), fireHitCd: Number((e.fireHitCd || 0).toFixed(2)),
        fireLock: Number((e.fireLock || 0).toFixed(2)), freezeLock: Number((e.freezeLock || 0).toFixed(2)),
        reactionCd: Number((e.reactionCd || 0).toFixed(2)), iceSlowTimer: Number((e.iceSlowTimer || 0).toFixed(2)),
        vulnTimer: Number((e.vulnTimer || 0).toFixed(2)), vulnMult: Number((e.vulnMult || 1).toFixed(2)),
        hasteTimer: Number((e.hasteTimer || 0).toFixed(2)), affixes: (e.affixes || []).slice(),
        bossShield: Math.round(e.bossShield || 0), summonedBy: e.summonedBy || 0
      })),
      boss: g.boss && !g.boss.dead ? {
        hp: Math.round(g.boss.hp), maxHp: g.boss.maxHp, phase: g.boss.bossPhase,
        variant: g.boss.bossVariant, base: g.boss.bossBase, name: g.boss.bossName, state: g.boss.bossState,
        affixes: (g.boss.affixes || []).slice(), shield: Math.round(g.boss.bossShield || 0)
      } : null,
      bullets: activeList(g.bullets).map((b) => ({ x: Number(b.x.toFixed(1)), y: Number(b.y.toFixed(1)), vx: b.vx, vy: b.vy, pierce: b.pierceLeft, bounce: b.bounceLeft, kind: b.kind || 'bullet', pierceObstacle: Boolean(b.pierceObstacle), life: Number(b.life.toFixed(2)) })),
      bulletCount: activeList(g.bullets).length,
      bigBubbles: activeList(g.bigBubbles).map((b) => ({ x: Number(b.x.toFixed(1)), y: Number(b.y.toFixed(1)) })),
      bigBubbleCount: activeList(g.bigBubbles).length,
      enemyBullets: activeList(g.enemyBullets).map((b) => ({ x: Number(b.x.toFixed(1)), y: Number(b.y.toFixed(1)), kind: b.kind, bounces: b.bounces || 0, overObstacle: Boolean(b.overObstacle), hp: b.hp || 0, radius: b.radius || 3 })),
      enemyBulletCount: activeList(g.enemyBullets).length,
      pickups: activeList(g.pickups).map((pk) => ({ kind: pk.kind, x: Math.round(pk.x), y: Math.round(pk.y), age: Number(pk.age.toFixed(2)) })),
      particles: activeList(g.particles).length,
      rings: activeList(g.rings).length,
      damageTexts: activeList(g.damageTexts).map((d) => d.text),
      stats: {
        ...g.stats,
        accuracy: computeAccuracy(g.stats.hits, g.stats.shots)
      },
      upgrades: g.player.upgrades,
      upgradesList: describeUpgrades(g.player.upgrades),
      specialsList: describeSpecials(g.player.specials || []),
      specials: (g.player.specials || []).slice(),
      specialPicked: g.specialPicked,
      totalCards: totalCardCount(g.player.upgrades),
      cardCap: CARD_HAND_CAP,
      choices: g.choices,
      specialChoices: g.specialChoices,
      pendingSpecial: g.pendingSpecial,
      cardMode: g.cardMode,
      cardReturnPhase: g.cardReturnPhase,
      recoveryMode: g.recoveryMode,
      result: g.result,
      records: { ...records },
      audio: audio.getState(),
      overlays: {
        ready: !el.ready.hidden,
        weapon: !el.weaponModal.hidden,
        pause: !el.pauseModal.hidden,
        card: !el.cardModal.hidden,
        special: !el.specialModal.hidden,
        result: !el.resultModal.hidden,
        codex: el.codexModal ? !el.codexModal.hidden : false,
        boss: !el.bossBar.hidden
      },
      camera: {
        x: Number(g.camera.x.toFixed(2)), y: Number(g.camera.y.toFixed(2)),
        w: g.camera.w, h: g.camera.h, scale: g.camera.scale, mode: g.camera.mode,
        maxX: Math.max(0, WORLD_W - g.camera.w), maxY: Math.max(0, activeWorldH - g.camera.h)
      },
      autoAim: {
        active: Boolean(g.autoAim && g.autoAim.active),
        moving: Boolean(g.autoAim && g.autoAim.moving),
        targetId: (g.autoAim && g.autoAim.targetId) || 0,
        x: Number(((g.autoAim && g.autoAim.x) || 0).toFixed(2)),
        y: Number(((g.autoAim && g.autoAim.y) || 0).toFixed(2)),
        range: Number(Math.max(150, Math.hypot(g.camera.w, g.camera.h) * 0.62).toFixed(1))
      },
      layout: {
        expanded: rootEl.dataset.expanded === '1',
        expanding: Boolean(expanding),
        locked: rootEl.dataset.locked === '1',
        pauseTab,
        pinBottom: Math.round(parseFloat(getComputedStyle(rootEl).getPropertyValue('--tbx-pin-bottom')) || 0),
        stageTransition: getComputedStyle(el.stage).transitionProperty,
        startDisabled: Boolean(el.startBtn.disabled)
      },
      stageSize: {
        canvasWidth: el.canvas.clientWidth, canvasHeight: el.canvas.clientHeight,
        internalWidth: el.canvas.width, internalHeight: el.canvas.height,
        worldWidth: activeWorldW, worldHeight: activeWorldH, bounds: { ...activeBounds },
        visibleWidth: g.camera.w, visibleHeight: g.camera.h, pixelScale: g.camera.scale,
        cssWidth: el.stage.clientWidth, cssHeight: el.stage.clientHeight,
        outerWidth: Math.round(el.stage.getBoundingClientRect().width),
        outerHeight: Math.round(el.stage.getBoundingClientRect().height),
        scale: Number(stageScale.toFixed(3)), orientation: rootEl.dataset.orientation,
        view: g.camera.mode
      },
      sticks: {
        move: { active: el.sticks.move.active, dx: el.sticks.move.dx, dy: el.sticks.move.dy, visible: Boolean(el.sticks.move.el && el.sticks.move.el.classList.contains('is-visible')) },
        aim: { active: el.sticks.aim.active, dx: el.sticks.aim.dx, dy: el.sticks.aim.dy }
      },
      mouse: { x: g.mouse.x, y: g.mouse.y, active: g.mouse.active },
      shakeEnabled: g.shakeEnabled,
      shakeLevel: g.shakeLevel,
      lowFx: Boolean(g.lowFx),
      reducedMotion: g.reducedMotion,
      inputMode: g.inputMode
    };
  }

  const test = {
    skipWave() { return skipWaveForTest(); },
    freezeWaveSpawns() {
      if (!g || !g.wavePlan) return false;
      g.waveSpawnIndex = g.wavePlan.spawns.length;
      g.waveTime = 0;
      g.waveClearDelay = -1e6;
      return true;
    },
    advance(seconds) {
      if (!g) return 0;
      let left = Math.max(0, Number(seconds) || 0);
      let guard = 0;
      while (left > 1e-6 && guard < 30000 && (g.phase === 'playing' || g.phase === 'portal')) {
        const dt = Math.min(1 / 60, left);
        step(dt);
        left -= dt;
        guard += 1;
      }
      return g.time;
    },
    spawnEnemy(type, x, y, opts = {}) {
      if (!g) return false;
      const e = spawnEnemy(type, x, y, opts);
      return Boolean(e);
    },
    spawnPickup(kind, x, y) { return Boolean(spawnPickup(kind, x, y)); },
    setCharge(value) {
      if (!g) return 0;
      const need = g.player.chargeNeed || chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
      g.player.charge = clamp(Number(value) || 0, 0, need);
      return g.player.charge;
    },
    maxCharge() {
      if (!g) return false;
      g.player.charge = g.player.chargeNeed || chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
      return checkChargeFull();
    },
    collectAllPickups() {
      if (!g) return 0;
      let count = 0;
      for (const pk of g.pickups) {
        if (!pk.active) continue;
        applyPickup(pk);
        count += 1;
      }
      return count;
    },
    enterPortal() {
      if (!g || g.phase !== 'portal' || !g.portal) return false;
      g.vacuum = true;
      g.portal.active = true;
      return advanceThroughPortal();
    },
    damagePlayer(amount, force = false) { return hurtPlayer(amount, { ignoreInvuln: force, ignorePhase: true }); },
    setPlayerPos(x, y, snap = false) {
      if (!g) return false;
      g.player.x = clamp(Number(x) || 0, activeBounds.left + g.player.radius, activeBounds.right - g.player.radius);
      g.player.y = clamp(Number(y) || 0, activeBounds.top + g.player.radius, activeBounds.bottom - g.player.radius);
      if (snap) { snapCamera(); updateCamera(0); }
      return true;
    },
    addCard(cardId, rarity = 'common') {
      if (!g) return false;
      const card = CARD_MAP[cardId];
      if (!card) return false;
      try {
        g.player.upgrades = applyCardPick(g.player.upgrades, { cardId, rarity, value: cardPickValue(card, rarity) });
        g.stats.cardsPicked += 1;
        recordCodex('cards', cardId);
        recalcPlayerStatsAfterCard(cardId);
        g.player.chargeNeed = chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
        return true;
      } catch (error) { return false; }
    },
    addSpecial(cardId) {
      if (!g || !SPECIAL_MAP[cardId]) return false;
      g.player.specials = (g.player.specials || []).concat(cardId);
      g.specialPicked += 1;
      recordCodex('specials', cardId);
      recalcPlayerStatsAfterCard('');
      return true;
    },
    selectUlt(id) {
      if (!ULTS[id]) return false;
      selectedUltId = id;
      if (g) { g.ultId = id; g.ultEnergy = 0; g.ultCooldown = 0; }
      updateHud();
      return true;
    },
    setUltEnergy(value) {
      if (!g) return 0;
      const ult = ULTS[g.ultId] || ULTS['sugar-overload'];
      g.ultEnergy = clamp(Number(value) || 0, 0, ult.energyMax);
      g.ultReadyPlayed = false;
      updateHud();
      return g.ultEnergy;
    },
    castUlt() { return castUlt(); },
    hurtEnemyAt(index, amount, opts = {}) {
      if (!g) return false;
      const list = g.enemies.filter((e) => !e.dead);
      const e = list[index];
      if (!e) return false;
      damageEnemy(e, amount, opts);
      return true;
    },
    setEnemyState(index, state) {
      if (!g) return false;
      const list = g.enemies.filter((e) => !e.dead);
      const e = list[index];
      if (!e) return false;
      e.state = state;
      return true;
    },
    setEnemyField(index, key, value) {
      if (!g) return false;
      const list = g.enemies.filter((e) => !e.dead);
      const e = list[index];
      if (!e || !(key in e)) return false;
      e[key] = value;
      return true;
    },
    openCodex(tab) { openCodex(tab || 'cards'); return true; },
    setLowFx(on) {
      if (!g) return false;
      g.lowFx = Boolean(on);
      if (g.lowFx) rootEl.dataset.lowfx = '1'; else delete rootEl.dataset.lowfx;
      return g.lowFx;
    },
    startWith(weaponId) {
      if (!g || !WEAPONS[weaponId]) return false;
      cancelLoop();
      ensureExpandedLayout();
      resetRun(weaponId);
      recordCodex('weapons', weaponId);
      g.phase = 'playing';
      el.weaponModal.hidden = true;
      el.ready.hidden = true;
      applyStageScale();
      startWave(1);
      ensureLoop();
      updateHud();
      return true;
    },
    fillCards() {
      if (!g) return 0;
      let guard = 0;
      while (totalCardCount(g.player.upgrades) < CARD_HAND_CAP && guard < 100) {
        guard += 1;
        let added = false;
        for (const card of CARDS) {
          if ((g.player.upgrades[card.id]?.count || 0) < card.max && totalCardCount(g.player.upgrades) < CARD_HAND_CAP) {
            try {
              g.player.upgrades = applyCardPick(g.player.upgrades, { cardId: card.id, rarity: 'common', value: cardPickValue(card, 'common') });
              g.stats.cardsPicked += 1;
              added = true;
            } catch (error) { /* full */ }
          }
        }
        if (!added) break;
      }
      recalcPlayerStatsAfterCard('');
      g.player.chargeNeed = chargeNeedFor(g.stats.cardsPicked, g.player.recoveryCount || 0);
      return totalCardCount(g.player.upgrades);
    },
    killAll() {
      if (!g) return;
      g.enemies.forEach((e) => { e.dead = true; });
      g.enemies = [];
      g.boss = null;
    },
    clearObstacles() {
      if (!g || !g.arena) return false;
      if (g.arena.obstacles) g.arena.obstacles.length = 0;
      if (g.arena.terrains) g.arena.terrains.length = 0;
      return true;
    },
    killBoss() {
      if (!g || !g.boss || g.boss.dead) return false;
      damageEnemy(g.boss, g.boss.hp + 9999, { source: 'test' });
      return g.boss === null;
    }
  };

  /* ---------------------------- Boot ------------------------------------- */

  resetRun('peashooter');
  bindEvents();
  applyStageScale();
  const pre = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
  if (pre && pre.matches) g.inputMode = 'touch';
  g.mouse.active = false;
  renderer.draw(g);
  updateHud();

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    cleanup.isInProgressState = true;
    cancelLoop();
    if (cardLockTimerId) { clearTimeout(cardLockTimerId); cardLockTimerId = 0; }
    if (cardRevealTimerId) { clearTimeout(cardRevealTimerId); cardRevealTimerId = 0; }
    if (levelUpTimerId) { clearTimeout(levelUpTimerId); levelUpTimerId = 0; }
    if (stickHideTimer) { clearTimeout(stickHideTimer); stickHideTimer = 0; }
    if (expandRaf) { cancelAnimationFrame(expandRaf); expandRaf = 0; }
    if (expandTimer) { clearTimeout(expandTimer); expandTimer = 0; }
    if (expandEndTimer) { clearTimeout(expandEndTimer); expandEndTimer = 0; }
    if (pinTimer) { clearTimeout(pinTimer); pinTimer = 0; }
    if (restartArmTimer) { clearTimeout(restartArmTimer); restartArmTimer = 0; }
    if (quitArmTimer) { clearTimeout(quitArmTimer); quitArmTimer = 0; }
    if (rootEl) {
      rootEl.dataset.expanded = '0';
      delete rootEl.dataset.locked;
      delete rootEl.dataset.expanding;
      rootEl.style.removeProperty('--tbx-pin-bottom');
    }
    abort.abort();
    if (resizeObserver) { resizeObserver.disconnect(); resizeObserver = null; }
    if (reducedQuery && reducedQuery.removeEventListener) {
      try { reducedQuery.removeEventListener('change', onReducedChange); } catch (error) { /* noop */ }
    }
    keys.clear();
    pointerState.mouseDown = false;
    audio.dispose();
    if (rootEl.__toybox === api) delete rootEl.__toybox;
    portal.remove();
    root.innerHTML = '';
    cleanup.isInProgressState = false;
  };
  cleanup.isInProgressState = false;
  cleanup.isInProgress = () => Boolean(g && (g.phase === 'playing' || g.phase === 'portal' || g.phase === 'paused'));
  cleanup.suspend = () => {
    if (!g || (g.phase !== 'playing' && g.phase !== 'portal')) return false;
    pauseGame(true);
    return true;
  };
  cleanup.resume = () => {
    if (!g || g.phase !== 'paused') return false;
    resumeGame();
    return true;
  };
  cleanup.getState = () => snapshot();
  const api = {
    snapshot, test, audio, cleanup,
    suspend: cleanup.suspend, resume: cleanup.resume, getState: snapshot
  };
  rootEl.__toybox = api;
  return cleanup;
}

export default { id, title, status, mount };