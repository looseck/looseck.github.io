/**
 * 赛博垃圾桶 — Web Audio 音效（全部程序化合成，无外部音频文件）
 * 只在首次用户交互后创建 AudioContext；dispose 时关闭并清理。
 */

export function createAudio() {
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
    master.gain.value = 0.5;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    return ctx;
  }

  function now() { return ctx.currentTime; }

  function tone({ freq = 440, type = 'sine', start = 0, duration = 0.16, gain = 0.2, slideTo = null, filter = null }) {
    if (muted || !ensure()) return;
    const ac = ctx;
    const t0 = now() + start;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    let node = osc;
    if (filter) {
      const biquad = ac.createBiquadFilter();
      biquad.type = filter.type || 'lowpass';
      biquad.frequency.value = filter.freq || 1200;
      biquad.Q.value = filter.q || 0.8;
      node.connect(biquad);
      node = biquad;
    }
    node.connect(amp);
    amp.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function noise({ start = 0, duration = 0.2, gain = 0.14, type = 'bandpass', freq = 900, q = 1.2 }) {
    if (muted || !ensure()) return;
    const ac = ctx;
    const t0 = now() + start;
    const frames = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, frames, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const biquad = ac.createBiquadFilter();
    biquad.type = type;
    biquad.frequency.value = freq;
    biquad.Q.value = q;
    const amp = ac.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(biquad);
    biquad.connect(amp);
    amp.connect(master);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  /* ---------------------------------------------------- 8-bit 分级开桶音效 */
  const cues = {
    flip() {
      tone({ freq: 620, type: 'square', duration: 0.06, gain: 0.07, slideTo: 880 });
      noise({ duration: 0.05, gain: 0.04, type: 'highpass', freq: 2600 });
    },
    pop() {
      noise({ duration: 0.16, gain: 0.1, type: 'bandpass', freq: 520, q: 0.9 });
      tone({ freq: 160, type: 'square', duration: 0.14, gain: 0.1, slideTo: 90 });
    },
    tick() {
      tone({ freq: 1500, type: 'square', duration: 0.03, gain: 0.035 });
    },
    // N：哐当（低频金属桶盖 + 短噪声）
    clank() {
      tone({ freq: 150, type: 'square', duration: 0.09, gain: 0.14, slideTo: 96 });
      noise({ duration: 0.12, gain: 0.12, type: 'bandpass', freq: 760, q: 1.1 });
      tone({ freq: 330, type: 'triangle', start: 0.09, duration: 0.14, gain: 0.07, slideTo: 240 });
    },
    // R：叮（清脆方波双音）
    ding() {
      tone({ freq: 1320, type: 'square', duration: 0.09, gain: 0.07 });
      tone({ freq: 1760, type: 'square', start: 0.08, duration: 0.18, gain: 0.06 });
      noise({ start: 0.02, duration: 0.08, gain: 0.045, type: 'highpass', freq: 3200 });
    },
    // SR：上升音阶（方波琶音）
    sr() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        tone({ freq, type: 'square', start: i * 0.075, duration: 0.16, gain: 0.08 });
        tone({ freq: freq / 2, type: 'triangle', start: i * 0.075, duration: 0.18, gain: 0.06 });
      });
      noise({ start: 0.1, duration: 0.3, gain: 0.05, type: 'bandpass', freq: 2400, q: 0.8 });
    },
    // SSR：号和弦（锯齿 + 方波大三和弦长音，带颤音）
    ssr() {
      [261.63, 329.63, 392, 523.25].forEach((freq, i) => {
        tone({ freq, type: 'sawtooth', start: i * 0.04, duration: 0.62, gain: 0.075, filter: { type: 'lowpass', freq: 2400 } });
        tone({ freq: freq * 2, type: 'square', start: i * 0.04, duration: 0.5, gain: 0.035 });
      });
      [0.12, 0.24, 0.36].forEach((s) => tone({ freq: 1046.5, type: 'square', start: s, duration: 0.1, gain: 0.045 }));
      noise({ start: 0.06, duration: 0.55, gain: 0.085, type: 'bandpass', freq: 2800, q: 0.5 });
    },
    // UR：故障低频（噪声爆裂 + 下滑锯齿 + 随机门控方波）
    ur() {
      noise({ start: 0, duration: 0.32, gain: 0.14, type: 'lowpass', freq: 420, q: 0.7 });
      [0, 0.22, 0.44, 0.66, 0.88, 1.1].forEach((s, i) => {
        tone({ freq: [92, 70, 110, 58, 84, 48][i], type: 'sawtooth', start: s, duration: 0.2, gain: 0.12, slideTo: [52, 40, 60, 32, 44, 26][i], filter: { type: 'lowpass', freq: 900 } });
      });
      [0.28, 0.54, 0.8, 1.04].forEach((s, i) => {
        tone({ freq: [1200, 700, 1500, 520][i], type: 'square', start: s, duration: 0.055, gain: 0.05 });
      });
      noise({ start: 0.3, duration: 0.9, gain: 0.085, type: 'bandpass', freq: 1800 + 300, q: 0.6 });
    },
    coin() {
      tone({ freq: 1046, type: 'square', duration: 0.07, gain: 0.06 });
      tone({ freq: 1568, type: 'square', start: 0.06, duration: 0.12, gain: 0.05 });
    },
    deny() {
      tone({ freq: 220, type: 'square', duration: 0.12, gain: 0.09, slideTo: 140 });
    },
    click() {
      tone({ freq: 900, type: 'square', duration: 0.04, gain: 0.045 });
    },
    support() {
      tone({ freq: 880, type: 'square', duration: 0.1, gain: 0.06 });
      tone({ freq: 1174, type: 'square', start: 0.1, duration: 0.14, gain: 0.05 });
    },
    reset() {
      tone({ freq: 640, type: 'square', duration: 0.3, gain: 0.08, slideTo: 170 });
      noise({ start: 0.04, duration: 0.26, gain: 0.055, type: 'lowpass', freq: 900 });
    }
  };

  function play(name) {
    if (muted || disposed) return false;
    const cue = cues[name];
    if (!cue) return false;
    try { cue(); } catch (e) { return false; }
    return true;
  }

  function setMuted(value) {
    muted = value === true;
    if (master) master.gain.value = muted ? 0 : 0.5;
  }

  function unlock() { ensure(); }

  function dispose() {
    disposed = true;
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    ctx = null;
    master = null;
  }

  return { play, setMuted, unlock, dispose, get muted() { return muted; } };
}
