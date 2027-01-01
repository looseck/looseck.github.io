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

  const cues = {
    flip() {
      tone({ freq: 520, type: 'triangle', duration: 0.09, gain: 0.1, slideTo: 700 });
      noise({ duration: 0.08, gain: 0.05, type: 'highpass', freq: 2200 });
    },
    pop() {
      noise({ duration: 0.18, gain: 0.12, type: 'bandpass', freq: 420, q: 0.9 });
      tone({ freq: 180, type: 'sine', duration: 0.16, gain: 0.16, slideTo: 320 });
    },
    tick() {
      tone({ freq: 1400, type: 'square', duration: 0.035, gain: 0.04 });
    },
    sr() {
      [0, 0.08, 0.16].forEach((start, i) => {
        tone({ freq: [660, 880, 1174][i], type: 'triangle', start, duration: 0.22, gain: 0.14 });
      });
    },
    ssr() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        tone({ freq, type: 'sawtooth', start: i * 0.075, duration: 0.34, gain: 0.1, filter: { type: 'lowpass', freq: 2600 } });
      });
      noise({ start: 0.1, duration: 0.5, gain: 0.1, type: 'bandpass', freq: 2400, q: 0.6 });
    },
    ur() {
      [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        tone({ freq, type: 'triangle', start: i * 0.085, duration: 0.5, gain: 0.12 });
        tone({ freq: freq * 2, type: 'sine', start: i * 0.085, duration: 0.4, gain: 0.04 });
      });
      noise({ start: 0.2, duration: 0.9, gain: 0.12, type: 'bandpass', freq: 3200, q: 0.5 });
    },
    coin() {
      tone({ freq: 1046, type: 'square', duration: 0.07, gain: 0.06 });
      tone({ freq: 1568, type: 'square', start: 0.06, duration: 0.12, gain: 0.05 });
    },
    deny() {
      tone({ freq: 220, type: 'square', duration: 0.12, gain: 0.09, slideTo: 140 });
    },
    click() {
      tone({ freq: 900, type: 'triangle', duration: 0.05, gain: 0.05 });
    },
    support() {
      tone({ freq: 880, type: 'sine', duration: 0.12, gain: 0.07 });
      tone({ freq: 1174, type: 'sine', start: 0.12, duration: 0.16, gain: 0.06 });
    },
    reset() {
      tone({ freq: 640, type: 'triangle', duration: 0.34, gain: 0.1, slideTo: 170 });
      noise({ start: 0.04, duration: 0.3, gain: 0.06, type: 'lowpass', freq: 900 });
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
