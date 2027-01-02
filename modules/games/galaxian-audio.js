/**
 * 小蜜蜂 GALAXIAN — Web Audio 音效（全部程序化合成，无外部音频文件）
 * 8-bit 砖块游戏机音色：方波 / 三角波 + 噪声。首次用户交互后创建 AudioContext；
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
  let noiseSeed = 0x85ebca6b;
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
    key() {
      tone({ freq: 880, type: 'square', duration: 0.035, gain: 0.045, slideTo: 660 });
      noise({ duration: 0.025, gain: 0.022, type: 'highpass', freq: 3200 });
    },
    dir() {
      tone({ freq: 588, type: 'square', duration: 0.03, gain: 0.034, slideTo: 482 });
      noise({ duration: 0.02, gain: 0.014, type: 'bandpass', freq: 1600 });
    },
    start() {
      [392, 523.25, 659.25].forEach((freq, i) => tone({ freq, type: 'square', start: i * 0.055, duration: 0.075, gain: 0.048 }));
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
    fire() {
      tone({ freq: 760, type: 'square', duration: 0.04, gain: 0.05, slideTo: 420 });
      noise({ duration: 0.02, gain: 0.014, type: 'highpass', freq: 2400 });
    },
    enemyFire() {
      tone({ freq: 340, type: 'square', duration: 0.035, gain: 0.022, slideTo: 220 });
    },
    kill() {
      tone({ freq: 340, type: 'square', duration: 0.09, gain: 0.05, slideTo: 110 });
      noise({ duration: 0.09, gain: 0.03, type: 'lowpass', freq: 800 });
    },
    flagshipKill() {
      tone({ freq: 260, type: 'square', duration: 0.2, gain: 0.065, slideTo: 58 });
      noise({ start: 0.02, duration: 0.32, gain: 0.044, type: 'lowpass', freq: 900 });
      tone({ freq: 523.25, type: 'square', start: 0.2, duration: 0.07, gain: 0.042 });
      tone({ freq: 783.99, type: 'square', start: 0.28, duration: 0.09, gain: 0.042 });
    },
    playerHit() {
      tone({ freq: 300, type: 'sawtooth', duration: 0.36, gain: 0.06, slideTo: 60 });
      noise({ start: 0.02, duration: 0.26, gain: 0.032, type: 'lowpass', freq: 600 });
    },
    wave() {
      tone({ freq: 523.25, type: 'square', duration: 0.055, gain: 0.04 });
      tone({ freq: 783.99, type: 'square', start: 0.06, duration: 0.07, gain: 0.042 });
    },
    clear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => tone({ freq, type: 'square', start: i * 0.065, duration: 0.08, gain: 0.048 }));
    },
    swarm() {
      [440, 587.33, 440, 587.33].forEach((freq, i) => tone({ freq, type: 'sawtooth', start: i * 0.075, duration: 0.07, gain: 0.04 }));
      noise({ start: 0.02, duration: 0.24, gain: 0.022, type: 'bandpass', freq: 1300 });
    },
    escape() {
      [880, 740, 622].forEach((freq, i) => tone({ freq, type: 'triangle', start: i * 0.06, duration: 0.07, gain: 0.04 }));
    },
    extra() {
      [659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => tone({ freq, type: 'triangle', start: i * 0.06, duration: 0.08, gain: 0.044 }));
    },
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
