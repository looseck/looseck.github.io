/* ==========================================================================
   Module: cyber-fishing-audio (霓虹钓手 · Web Audio 实时合成)
   --------------------------------------------------------------------------
   零音频文件：抛竿 / 入水 / 试探 / 咬钩 / 提竿 / 卷线 tick / 冲刺 / 张力告急 /
   五档上鱼 / 脱钩 / 断线 / 图鉴 / 金币 / 升级 / UI 轻点，全部现场合成。
   首次用户交互后才创建 AudioContext；静音时不创建也不调度任何节点；
   离开路由 destroy() 关闭上下文并清空全部定时器与音源。
   ========================================================================== */

const MASTER_GAIN = 0.34;
const MAX_VOICES = 12;
const REEL_TICK_MS = 90;
const DANGER_BASE_MS = 350;
const DANGER_MIN_MS = 200;

export function createFishingAudio({ enabled = true } = {}) {
  let enabledState = Boolean(enabled);
  let ctx = null;
  let master = null;
  let compressor = null;
  const activeVoices = new Set();
  let voiceSeq = 0;
  let reelTimer = 0;
  let dangerTimer = 0;
  let reelOn = false;
  let dangerLevel = 0;
  let chargeNodes = null;
  let destroyed = false;
  const plays = [];
  const timers = new Set();

  function ensureContext() {
    if (destroyed || !enabledState) return null;
    if (ctx) return ctx;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
    } catch (error) {
      ctx = null;
      return null;
    }
    master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    master.connect(compressor);
    compressor.connect(ctx.destination);
    return ctx;
  }

  function resume() {
    const context = ensureContext();
    if (context && context.state === 'suspended' && typeof context.resume === 'function') {
      context.resume().catch(() => {});
    }
    return context;
  }

  function canPlay() {
    if (destroyed || !enabledState) return false;
    if (activeVoices.size >= MAX_VOICES) return false;
    return true;
  }

  function tone({ type = 'square', from = 440, to = from, dur = 0.12, gain = 0.08, delay = 0, when = 0 } = {}) {
    if (!canPlay()) return;
    const context = resume();
    if (!context) return;
    const start = context.currentTime + Math.max(0, when || delay || 0);
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.02, dur * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp);
    amp.connect(master);
    const voiceId = ++voiceSeq;
    activeVoices.add(voiceId);
    const release = () => {
      if (!activeVoices.delete(voiceId)) return;
      try {
        osc.disconnect();
        amp.disconnect();
      } catch {}
    };
    osc.onended = release;
    later(release, (dur + 0.1) * 1000);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function noise({ dur = 0.15, from = 1200, to = from, q = 0.8, gain = 0.1, type = 'bandpass', delay = 0 } = {}) {
    if (!canPlay()) return;
    const context = resume();
    if (!context) return;
    const start = context.currentTime + Math.max(0, delay || 0);
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * dur), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(60, from), start);
    if (to !== from) filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), start + dur);
    const amp = context.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.02, dur * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    const voiceId = ++voiceSeq;
    activeVoices.add(voiceId);
    const release = () => {
      if (!activeVoices.delete(voiceId)) return;
      try {
        source.disconnect();
        filter.disconnect();
        amp.disconnect();
      } catch {}
    };
    source.onended = release;
    later(release, (dur + 0.1) * 1000);
    source.start(start);
    source.stop(start + dur + 0.02);
  }

  function later(fn, ms) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function clearTimer(id) {
    if (!id) return;
    window.clearTimeout(id);
    timers.delete(id);
  }

  function stopCharge() {
    if (!chargeNodes || !ctx) {
      chargeNodes = null;
      return;
    }
    const { osc, amp } = chargeNodes;
    try {
      amp.gain.cancelScheduledValues(ctx.currentTime);
      amp.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      osc.stop(ctx.currentTime + 0.05);
    } catch {}
    chargeNodes = null;
  }

  const api = {
    play(event, params = {}) {
      if (destroyed || !enabledState) return false;
      plays.push(event);
      if (plays.length > 120) plays.shift();
      switch (event) {
        case 'charge': {
          const context = resume();
          if (!context) return false;
          if (chargeNodes) return true;
          const osc = context.createOscillator();
          const amp = context.createGain();
          const filter = context.createBiquadFilter();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(180, context.currentTime);
          filter.type = 'lowpass';
          filter.frequency.value = 1400;
          amp.gain.setValueAtTime(0.0001, context.currentTime);
          amp.gain.exponentialRampToValueAtTime(0.05, context.currentTime + 0.08);
          osc.connect(filter);
          filter.connect(amp);
          amp.connect(master);
          osc.start();
          chargeNodes = { osc, amp };
          return true;
        }
        case 'cast': {
          noise({ dur: 0.18, from: params.far ? 1200 : 900, to: params.far ? 3200 : 2400, gain: 0.09, q: 1 });
          tone({ type: 'square', from: 210, to: 90, dur: 0.1, gain: 0.05 });
          return true;
        }
        case 'splash': {
          noise({ dur: 0.26, from: 900, to: 320, gain: params.far ? 0.13 : 0.1, q: 0.7 });
          tone({ type: 'sine', from: 320, to: 110, dur: 0.14, gain: 0.07 });
          return true;
        }
        case 'nibble': {
          tone({ type: 'triangle', from: 1400, to: 1300, dur: 0.04, gain: 0.035 });
          tone({ type: 'triangle', from: 1500, to: 1400, dur: 0.04, gain: 0.03, delay: 0.12 });
          return true;
        }
        case 'bite': {
          tone({ type: 'square', from: 880, to: 1320, dur: 0.09, gain: 0.07 });
          tone({ type: 'square', from: 1320, to: 1760, dur: 0.07, gain: 0.05, delay: 0.08 });
          tone({ type: 'sine', from: 260, to: 140, dur: 0.12, gain: 0.06, delay: 0.02 });
          return true;
        }
        case 'hook': {
          tone({ type: 'triangle', from: 440, to: 1760, dur: 0.1, gain: 0.07 });
          noise({ dur: 0.06, from: 2400, to: 3000, gain: 0.04 });
          return true;
        }
        case 'reel-tick': {
          noise({ dur: 0.03, from: 1500, to: 1900, gain: 0.023, q: 2 });
          return true;
        }
        case 'dash': {
          tone({ type: 'sawtooth', from: 220, to: 520, dur: 0.16, gain: 0.05 });
          noise({ dur: 0.14, from: 1400, to: 700, gain: 0.06 });
          return true;
        }
        case 'danger': {
          tone({ type: 'square', from: params.high ? 880 : 660, dur: 0.09, gain: 0.045 });
          return true;
        }
        case 'miss': {
          tone({ type: 'triangle', from: 392, to: 220, dur: 0.2, gain: 0.05 });
          return true;
        }
        case 'break': {
          noise({ dur: 0.04, from: 3000, to: 3200, gain: 0.16, q: 2.4 });
          tone({ type: 'triangle', from: 1200, to: 180, dur: 0.34, gain: 0.07, delay: 0.02 });
          tone({ type: 'sine', from: 90, to: 55, dur: 0.2, gain: 0.08, delay: 0.06 });
          return true;
        }
        case 'judge-great': {
          tone({ type: 'square', from: 880, to: 1320, dur: 0.07, gain: 0.06 });
          tone({ type: 'square', from: 1320, to: 1760, dur: 0.09, gain: 0.05, delay: 0.06 });
          noise({ dur: 0.07, from: 3200, to: 4400, gain: 0.03, q: 1.4 });
          return true;
        }
        case 'judge-good': {
          tone({ type: 'square', from: 660, to: 880, dur: 0.07, gain: 0.05 });
          tone({ type: 'triangle', from: 990, to: 990, dur: 0.06, gain: 0.035, delay: 0.05 });
          return true;
        }
        case 'judge-ok': {
          tone({ type: 'triangle', from: 520, to: 580, dur: 0.06, gain: 0.04 });
          return true;
        }
        case 'judge-miss': {
          tone({ type: 'sawtooth', from: 320, to: 170, dur: 0.13, gain: 0.045 });
          noise({ dur: 0.08, from: 900, to: 500, gain: 0.035 });
          return true;
        }
        case 'surge': {
          tone({ type: 'sawtooth', from: 190, to: 88, dur: 0.2, gain: 0.055 });
          noise({ dur: 0.18, from: 760, to: 320, gain: 0.055, q: 0.9 });
          return true;
        }
        case 'tug-fail': {
          tone({ type: 'triangle', from: 520, to: 150, dur: 0.3, gain: 0.06 });
          noise({ dur: 0.12, from: 1800, to: 500, gain: 0.05 });
          return true;
        }
        case 'catch-common': {
          tone({ type: 'square', from: 523, to: 784, dur: 0.12, gain: 0.06 });
          tone({ type: 'square', from: 784, to: 1047, dur: 0.14, gain: 0.05, delay: 0.12 });
          return true;
        }
        case 'catch-rare': {
          [659, 784, 1047].forEach((freq, index) => {
            tone({ type: 'square', from: freq, to: freq, dur: 0.1, gain: 0.05, delay: index * 0.09 });
          });
          tone({ type: 'triangle', from: 1568, to: 1976, dur: 0.22, gain: 0.035, delay: 0.26 });
          return true;
        }
        case 'catch-epic': {
          [523, 659, 784, 1047].forEach((freq, index) => {
            tone({ type: 'square', from: freq, to: freq, dur: 0.11, gain: 0.05, delay: index * 0.08 });
          });
          tone({ type: 'sine', from: 90, to: 45, dur: 0.2, gain: 0.09, delay: 0.05 });
          noise({ dur: 0.28, from: 4000, to: 6000, gain: 0.03, delay: 0.1 });
          return true;
        }
        case 'catch-legend': {
          [523, 659, 784, 1047, 1319, 1568].forEach((freq, index) => {
            tone({ type: 'square', from: freq, to: freq, dur: 0.12, gain: 0.05, delay: index * 0.075 });
          });
          tone({ type: 'sine', from: 95, to: 45, dur: 0.22, gain: 0.09, delay: 0.06 });
          tone({ type: 'sine', from: 95, to: 45, dur: 0.22, gain: 0.08, delay: 0.34 });
          tone({ type: 'triangle', from: 1568, to: 2093, dur: 0.7, gain: 0.03, delay: 0.4 });
          return true;
        }
        case 'catch-exotic': {
          [523, 659, 784, 1047, 1319, 1568].forEach((freq, index) => {
            tone({ type: 'square', from: freq, to: freq, dur: 0.14, gain: 0.05, delay: index * 0.08 });
          });
          tone({ type: 'sine', from: 196, to: 98, dur: 0.6, gain: 0.09, delay: 0.1 });
          tone({ type: 'triangle', from: 220, to: 110, dur: 0.6, gain: 0.05, delay: 0.12 });
          noise({ dur: 0.5, from: 600, to: 2400, gain: 0.05, delay: 0.2 });
          tone({ type: 'sine', from: 95, to: 45, dur: 0.25, gain: 0.09, delay: 0.5 });
          return true;
        }
        case 'catch-junk': {
          tone({ type: 'square', from: 330, to: 247, dur: 0.1, gain: 0.045 });
          tone({ type: 'square', from: 247, to: 196, dur: 0.12, gain: 0.04, delay: 0.1 });
          return true;
        }
        case 'dex': {
          tone({ type: 'triangle', from: 1047, to: 1568, dur: 0.22, gain: 0.04 });
          return true;
        }
        case 'coins': {
          tone({ type: 'square', from: 988, to: 988, dur: 0.06, gain: 0.04 });
          tone({ type: 'square', from: 1319, to: 1319, dur: 0.07, gain: 0.035, delay: 0.05 });
          return true;
        }
        case 'upgrade': {
          [392, 523, 659, 784, 1047].forEach((freq, index) => {
            tone({ type: 'triangle', from: freq, to: freq, dur: 0.12, gain: 0.045, delay: index * 0.07 });
          });
          noise({ dur: 0.3, from: 3000, to: 5000, gain: 0.025, delay: 0.15 });
          return true;
        }
        case 'ui': {
          tone({ type: 'triangle', from: 620, to: 600, dur: 0.03, gain: 0.025 });
          return true;
        }
        default:
          return false;
      }
    },

    setCharge(value) {
      if (!chargeNodes || !ctx) return;
      const v = Math.min(1, Math.max(0, Number(value) || 0));
      const freq = 180 + v * 460;
      try {
        chargeNodes.osc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.02);
      } catch {}
    },

    stopCharge,

    startReelTick() {
      if (destroyed || !enabledState || reelOn) return;
      reelOn = true;
      const tick = () => {
        if (!reelOn) return;
        api.play('reel-tick');
        reelTimer = later(tick, REEL_TICK_MS);
      };
      tick();
    },

    stopReelTick() {
      reelOn = false;
      clearTimer(reelTimer);
      reelTimer = 0;
    },

    setDanger(level) {
      const value = Math.min(1, Math.max(0, Number(level) || 0));
      dangerLevel = value;
      if (value < 0.75) {
        clearTimer(dangerTimer);
        dangerTimer = 0;
        return;
      }
      if (dangerTimer) return;
      const beep = () => {
        if (dangerLevel < 0.75) {
          dangerTimer = 0;
          return;
        }
        api.play('danger', { high: dangerLevel > 0.9 });
        const interval = DANGER_BASE_MS - (dangerLevel - 0.75) / 0.25 * (DANGER_BASE_MS - DANGER_MIN_MS);
        dangerTimer = later(beep, interval);
      };
      beep();
    },

    setEnabled(next) {
      const value = Boolean(next);
      if (value === enabledState) return;
      enabledState = value;
      if (!value) {
        api.stopCharge();
        api.stopReelTick();
        api.setDanger(0);
      }
    },

    get enabled() {
      return enabledState;
    },

    get state() {
      return {
        enabled: enabledState,
        contextCreated: Boolean(ctx),
        contextState: ctx ? ctx.state : 'none',
        voices: activeVoices.size,
        reelTicking: reelOn,
        dangerScheduled: Boolean(dangerTimer),
        plays: plays.slice(),
        timers: timers.size
      };
    },

    destroy() {
      destroyed = true;
      enabledState = false;
      api.stopCharge();
      api.stopReelTick();
      api.setDanger(0);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      if (ctx) {
        try {
          ctx.close();
        } catch {}
      }
      ctx = null;
      master = null;
      compressor = null;
      activeVoices.clear();
    }
  };

  return api;
}
