/**
 * 霓虹贪吃蛇 — Web Audio 音效（全部程序化合成，无外部音频文件）
 * 只在首次用户交互后创建 AudioContext；dispose 时关闭并清理。
 * 8-bit 街机键帽 + 能量核心提示音，增益压低避免刺耳。
 */

// Local PRNG for noise buffers: keeps Math.random() untouched so the game's
// food placement (and deterministic tests that stub Math.random) stay intact.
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

  function tone({ freq = 440, type = 'square', start = 0, duration = 0.08, gain = 0.06, slideTo = null }) {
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

  function noise({ start = 0, duration = 0.03, gain = 0.03, type = 'highpass', freq = 2600 }) {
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

  /* ---------------------------------------------------- 街机键帽音效 */
  const cues = {
    // 通用终端键帽：短促方波下落 + 一点塑料咔哒噪声
    key() {
      tone({ freq: 880, type: 'square', duration: 0.035, gain: 0.045, slideTo: 660 });
      noise({ duration: 0.025, gain: 0.022, type: 'highpass', freq: 3200 });
    },
    // 方向键：更短更闷的拨片声，按方向略微错开音高
    dir(dir = 'up') {
      const base = { up: 620, right: 588, down: 523, left: 554 }[dir] || 620;
      tone({ freq: base, type: 'square', duration: 0.03, gain: 0.04, slideTo: base * 0.82 });
      noise({ duration: 0.02, gain: 0.016, type: 'bandpass', freq: 1800 });
    },
    // 开始游戏：三音上行启动
    start() {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        tone({ freq, type: 'square', start: i * 0.055, duration: 0.075, gain: 0.05 });
      });
      noise({ start: 0.02, duration: 0.1, gain: 0.02, type: 'highpass', freq: 3600 });
    },
    // 暂停：双音下落
    pause() {
      tone({ freq: 659.25, type: 'square', duration: 0.055, gain: 0.042 });
      tone({ freq: 440, type: 'square', start: 0.055, duration: 0.075, gain: 0.042 });
    },
    // 继续：双音上行
    resume() {
      tone({ freq: 440, type: 'square', duration: 0.05, gain: 0.042 });
      tone({ freq: 659.25, type: 'square', start: 0.05, duration: 0.075, gain: 0.045 });
    },
    // 重开：下滑扫频
    reset() {
      tone({ freq: 520, type: 'sawtooth', duration: 0.16, gain: 0.045, slideTo: 170 });
      noise({ start: 0.02, duration: 0.09, gain: 0.02, type: 'lowpass', freq: 1400 });
    },
    // 模式拨片：两音确认
    mode() {
      tone({ freq: 392, type: 'square', duration: 0.045, gain: 0.04 });
      tone({ freq: 587.33, type: 'square', start: 0.045, duration: 0.07, gain: 0.04 });
    },
    // 吃到能量核心：清脆金币式双音
    eat() {
      tone({ freq: 987.77, type: 'square', duration: 0.045, gain: 0.04 });
      tone({ freq: 1318.51, type: 'square', start: 0.045, duration: 0.075, gain: 0.036 });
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
    try { cue(detail); } catch (error) { return false; }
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
