/**
 * 坦克大战 — Web Audio 音效（全部程序化合成，无外部音频文件）
 * 8-bit 砖块游戏机音色：方波 + 噪声。只在首次用户交互后创建 AudioContext；
 * dispose 时关闭并清理。噪声用本地 PRNG，不碰 Math.random()，避免影响对局 rng。
 */

function nextNoiseSeed(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 0xffffffff;
  };
}

export function createAudio() {
  let noiseSeed = 0x9e3779b9;
  let ctx = null;
  let master = null;
  let muted = false;
  let disposed = false;

  function ensure() {
    if (disposed) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    return ctx;
  }

  function tone({ freq = 440, type = 'square', start = 0, duration = 0.08, gain = 0.05, slideTo = null }) {
    if (muted || !ensure()) return;
    const ac = ctx;
    const t0 = ac.currentTime + start;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function noise({ start = 0, duration = 0.03, gain = 0.03, type = 'lowpass', freq = 1800 }) {
    if (muted || !ensure()) return;
    const ac = ctx;
    const t0 = ac.currentTime + start;
    const frames = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, frames, ac.sampleRate);
    const data = buffer.getChannelData(0);
    const rand = nextNoiseSeed(noiseSeed);
    noiseSeed = (noiseSeed + 0x6d2b79f5) >>> 0;
    for (let i = 0; i < frames; i += 1) data[i] = (rand() * 2 - 1) * (1 - i / frames);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const biquad = ac.createBiquadFilter();
    biquad.type = type;
    biquad.frequency.value = freq;
    const amp = ac.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(biquad);
    biquad.connect(amp);
    amp.connect(master);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  const cues = {
    // 终端键帽：短促塑料咔哒
    key() {
      tone({ freq: 880, type: 'square', duration: 0.035, gain: 0.045, slideTo: 660 });
      noise({ duration: 0.025, gain: 0.022, type: 'highpass', freq: 3200 });
    },
    // 方向键：更闷的拨片声
    dir(dir = 'up') {
      const base = { up: 620, right: 588, down: 523, left: 554 }[dir] || 620;
      tone({ freq: base, type: 'square', duration: 0.03, gain: 0.036, slideTo: base * 0.82 });
      noise({ duration: 0.02, gain: 0.014, type: 'bandpass', freq: 1600 });
    },
    // 开始游戏：三音上行启动
    start() {
      [392, 523.25, 659.25].forEach((freq, i) => {
        tone({ freq, type: 'square', start: i * 0.055, duration: 0.075, gain: 0.048 });
      });
    },
    pause() {
      tone({ freq: 659.25, type: 'square', duration: 0.055, gain: 0.04 });
      tone({ freq: 440, type: 'square', start: 0.055, duration: 0.075, gain: 0.04 });
    },
    resume() {
      tone({ freq: 440, type: 'square', duration: 0.05, gain: 0.04 });
      tone({ freq: 659.25, type: 'square', start: 0.05, duration: 0.075, gain: 0.042 });
    },
    reset() {
      tone({ freq: 520, type: 'sawtooth', duration: 0.15, gain: 0.042, slideTo: 170 });
      noise({ start: 0.02, duration: 0.08, gain: 0.018, type: 'lowpass', freq: 1400 });
    },
    mode() {
      tone({ freq: 392, type: 'square', duration: 0.045, gain: 0.04 });
      tone({ freq: 587.33, type: 'square', start: 0.045, duration: 0.07, gain: 0.04 });
    },
    // 开火：方波 720→420Hz 40ms
    fire() {
      tone({ freq: 720, type: 'square', duration: 0.04, gain: 0.05, slideTo: 420 });
      noise({ duration: 0.02, gain: 0.014, type: 'highpass', freq: 2400 });
    },
    // 敌方开火：更闷更短，避免抢戏
    enemyFire() {
      tone({ freq: 360, type: 'square', duration: 0.035, gain: 0.026, slideTo: 240 });
    },
    // 命中砖墙：低通噪声 30ms
    brickHit() {
      noise({ duration: 0.03, gain: 0.03, type: 'lowpass', freq: 900 });
    },
    // 命中钢墙：金属短鸣
    steelHit() {
      tone({ freq: 1320, type: 'square', duration: 0.035, gain: 0.032, slideTo: 980 });
      noise({ duration: 0.02, gain: 0.016, type: 'bandpass', freq: 2600 });
    },
    // 击毁敌坦克：下行方波 + 噪声 120ms
    enemyKill() {
      tone({ freq: 320, type: 'square', duration: 0.12, gain: 0.055, slideTo: 90 });
      noise({ duration: 0.12, gain: 0.036, type: 'lowpass', freq: 700 });
    },
    // 重甲被第一发打裂
    armor() {
      tone({ freq: 980, type: 'square', duration: 0.05, gain: 0.036, slideTo: 700 });
    },
    // 玩家被击毁：下行长音 400ms
    playerHit() {
      tone({ freq: 300, type: 'sawtooth', duration: 0.4, gain: 0.06, slideTo: 60 });
      noise({ start: 0.02, duration: 0.3, gain: 0.034, type: 'lowpass', freq: 600 });
    },
    // 护盾挡弹
    shield() {
      tone({ freq: 1040, type: 'triangle', duration: 0.05, gain: 0.034, slideTo: 780 });
    },
    // 拾取补给：上行三连音
    pickup() {
      [523.25, 659.25, 880].forEach((freq, i) => {
        tone({ freq, type: 'square', start: i * 0.045, duration: 0.06, gain: 0.046 });
      });
    },
    // 基地被毁：低沉长音 600ms
    baseHit() {
      tone({ freq: 180, type: 'sawtooth', duration: 0.6, gain: 0.065, slideTo: 48 });
      noise({ start: 0.03, duration: 0.45, gain: 0.038, type: 'lowpass', freq: 420 });
    },
    // 过关：四音琶音
    stageClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        tone({ freq, type: 'square', start: i * 0.07, duration: 0.085, gain: 0.05 });
      });
    },
    // 超频启动
    overdrive() {
      [330, 494, 660, 880].forEach((freq, i) => {
        tone({ freq, type: 'square', start: i * 0.04, duration: 0.07, gain: 0.044 });
      });
    },
    // 波次开场：两音上行
    wave() {
      tone({ freq: 523.25, type: 'square', duration: 0.055, gain: 0.04 });
      tone({ freq: 783.99, type: 'square', start: 0.06, duration: 0.07, gain: 0.042 });
    },
    // BOSS 警告：三连急促警报
    warning() {
      [0, 0.16, 0.32].forEach((start) => {
        tone({ freq: 880, type: 'square', start, duration: 0.07, gain: 0.045 });
        tone({ freq: 660, type: 'square', start: start + 0.07, duration: 0.07, gain: 0.045 });
      });
    },
    // BOSS 狂暴：下行锯齿 + 噪声
    enrage() {
      tone({ freq: 180, type: 'sawtooth', duration: 0.34, gain: 0.065, slideTo: 520 });
      noise({ start: 0.04, duration: 0.22, gain: 0.028, type: 'bandpass', freq: 1200 });
    },
    // 击毁 BOSS：长爆炸
    bossKill() {
      tone({ freq: 240, type: 'square', duration: 0.22, gain: 0.07, slideTo: 52 });
      noise({ start: 0.02, duration: 0.42, gain: 0.05, type: 'lowpass', freq: 900 });
      tone({ freq: 523.25, type: 'square', start: 0.28, duration: 0.08, gain: 0.045 });
      tone({ freq: 783.99, type: 'square', start: 0.36, duration: 0.1, gain: 0.045 });
    },
    // 游戏结束：低频下滑 + 短噪声
    over() {
      tone({ freq: 220, type: 'sawtooth', duration: 0.34, gain: 0.06, slideTo: 66 });
      noise({ start: 0.02, duration: 0.24, gain: 0.03, type: 'lowpass', freq: 700 });
    }
  };

  function play(name, detail) {
    if (muted || disposed) return false;
    const cue = cues[name];
    if (!cue) return false;
    try {
      cue(detail);
    } catch (error) {
      return false;
    }
    return true;
  }

  function setMuted(value) {
    muted = value === true;
    if (master) master.gain.value = muted ? 0 : 0.5;
  }

  function unlock() {
    ensure();
  }

  function dispose() {
    disposed = true;
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    ctx = null;
    master = null;
  }

  return {
    play,
    setMuted,
    unlock,
    dispose,
    get muted() {
      return muted;
    }
  };
}
